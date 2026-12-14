"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { BasisSnapshot, GateEvaluationResult, OhlcvBar, OhlcvTimeframe, PoolSearchResult, XStockPoolConfig } from "@temper/core";
import { Globe } from "lucide-react";
import { BackpackLogo, PreStocksLogo, XStocksLogo } from "@/components/brand/issuer-logos";
import { GlassSearch, type GlassSearchLayer } from "./ui/glass-search";
import { lintPineScript, type LintReport } from "@temper/core/linter";
import {
  PINE_PRESETS,
  type PineExecutionResult,
} from "@temper/core/pine";
import { TemperChart } from "./TemperChart";
import { PineCodeEditor } from "./PineCodeEditor";
import { PreFlightGatePanel } from "./PreFlightGatePanel";
import { ShadowWebhookPanel } from "./ShadowWebhookPanel";
import { MorphSelect } from "./motion/morph-select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "./motion/tabs";
import { AgentProgress } from "./motion/agent-progress";
import { useLocalStorageState } from "@/lib/use-local-state";
import {
  CUSTOM_PINE_PRESET_ID,
  consumePendingBacktesterReplay,
  getBacktesterMemory,
  setBacktesterMemory,
} from "@/lib/workspace-memory";

export interface TerminalHeaderKpis {
  verifiedPoolCount: number;
}

interface PineTerminalProps {
  pools: XStockPoolConfig[];
  initialPoolAddress: string;
  initialBars: OhlcvBar[];
  initialBasis: BasisSnapshot;
  headerKpis?: TerminalHeaderKpis;
}

export function PineTerminal({
  pools,
  initialPoolAddress,
  initialBars,
  initialBasis,
  headerKpis,
}: PineTerminalProps) {
  // Capture pending Terminal -> Backtester replay handoff OR prior in-memory session once on mount
  const bootState = useRef<{
    pendingReplay: ReturnType<typeof consumePendingBacktesterReplay>;
    savedMemory: ReturnType<typeof getBacktesterMemory>;
  } | null>(null);
  if (bootState.current === null) {
    const pendingReplay = consumePendingBacktesterReplay();
    const savedMemory = pendingReplay ? null : getBacktesterMemory();
    bootState.current = { pendingReplay, savedMemory };
  }
  const { pendingReplay, savedMemory } = bootState.current;

  const [availablePools, setAvailablePools] = useState<XStockPoolConfig[]>(pools);
  const [selectedPoolAddress, setSelectedPoolAddress] = useState<string>(() => {
    const candidate = pendingReplay?.poolAddress ?? savedMemory?.poolAddress;
    if (candidate && pools.some((p) => p.poolAddress === candidate)) {
      return candidate;
    }
    return initialPoolAddress;
  });
  const searchCacheRef = useRef<Map<string, PoolSearchResult>>(new Map());
  const [timeframe, setTimeframe] = useState<OhlcvTimeframe>(
    () => pendingReplay?.timeframe ?? savedMemory?.timeframe ?? "1h"
  );
  const [dockTab, setDockTab] = useLocalStorageState<"gate" | "shadow">(
    "temper:ui:backtester:dockTab",
    "gate",
    (v): v is "gate" | "shadow" => v === "gate" || v === "shadow"
  );
  const [selectedPresetId, setSelectedPresetId] = useState<string>(
    () => pendingReplay?.presetId ?? savedMemory?.presetId ?? PINE_PRESETS[0]!.id
  );
  const [importedFileName, setImportedFileName] = useState<string | null>(
    () => pendingReplay?.customName ?? savedMemory?.customName ?? null
  );
  const [source, setSource] = useState<string>(
    () => pendingReplay?.source ?? savedMemory?.source ?? PINE_PRESETS[0]!.source
  );

  const [bars, setBars] = useState<OhlcvBar[]>(initialBars);
  const [basis, setBasis] = useState<BasisSnapshot | null>(initialBasis);
  const [loadingMarket, setLoadingMarket] = useState(false);

  const [lintReport, setLintReport] = useState<LintReport>(() =>
    lintPineScript(pendingReplay?.source ?? savedMemory?.source ?? PINE_PRESETS[0]!.source)
  );
  const [execResult, setExecResult] = useState<PineExecutionResult | null>(
    () => savedMemory?.execResult ?? null
  );
  const [runningWorker, setRunningWorker] = useState(false);
  const [workerDurationMs, setWorkerDurationMs] = useState<number | null>(
    () => savedMemory?.workerDurationMs ?? null
  );
  const [gateEval, setGateEval] = useState<GateEvaluationResult | null>(
    () => savedMemory?.gateEval ?? null
  );
  const [gateError, setGateError] = useState<string | null>(null);
  const [evaluatingGate, setEvaluatingGate] = useState(false);
  const [lastEvaluatedSource, setLastEvaluatedSource] = useState<string | null>(
    () => savedMemory?.lastEvaluatedSource ?? null
  );
  const [replayTrigger, setReplayTrigger] = useState(0);
  const [workerError, setWorkerError] = useState<string | null>(null);
  const [replayProgress, setReplayProgress] = useState<{
    active: boolean;
    currentTimestampSec: number | null;
  }>({ active: false, currentTimestampSec: null });

  const abortRef = useRef<AbortController | null>(null);
  const requestIdRef = useRef(0);
  const marketReqIdRef = useRef(0);

  const selectedPool = useMemo(
    () => availablePools.find((p) => p.poolAddress === selectedPoolAddress) ?? availablePools[0]!,
    [availablePools, selectedPoolAddress]
  );

  // Instant client-side static lint whenever source changes
  useEffect(() => {
    setLintReport(lintPineScript(source));
  }, [source]);

  // Persist backtester script, pool, timeframe, and results in client memory until page reload
  useEffect(() => {
    setBacktesterMemory({
      poolAddress: selectedPoolAddress,
      timeframe,
      presetId: selectedPresetId,
      source,
      customName: importedFileName,
      execResult,
      workerDurationMs,
      gateEval,
      lastEvaluatedSource,
    });
  }, [
    selectedPoolAddress,
    timeframe,
    selectedPresetId,
    source,
    importedFileName,
    execResult,
    workerDurationMs,
    gateEval,
    lastEvaluatedSource,
  ]);

  // Execute Pine in the server-side worker_threads sandbox (CSP-safe without browser unsafe-eval)
  const runInWorker = useCallback(
    (
      scriptSource: string,
      ohlcvBars: OhlcvBar[],
      pool: XStockPoolConfig,
      tf: OhlcvTimeframe,
      options?: { animateReplay?: boolean }
    ) => {
      if (ohlcvBars.length === 0 || !scriptSource.trim()) return;
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      const reqId = ++requestIdRef.current;
      setRunningWorker(true);
      setWorkerError(null);

      void (async () => {
        try {
          const res = await fetch("/api/pine/run", {
            method: "POST",
            headers: { "content-type": "application/json" },
            signal: controller.signal,
            body: JSON.stringify({
              source: scriptSource,
              poolAddress: pool.poolAddress,
              symbol: pool.pairLabel,
              timeframe: tf,
            }),
          });
          if (reqId !== requestIdRef.current) return;
          if (!res.ok) {
            setWorkerError(
              res.status === 429
                ? "Too many Pine runs in a short window. Wait a few seconds and retry."
                : res.status === 413
                  ? "Pine script exceeds the maximum size limit."
                  : "Pine backtest failed to run. Check syntax or retry."
            );
            setRunningWorker(false);
            return;
          }
          const json = (await res.json()) as {
            lint?: LintReport;
            result?: PineExecutionResult;
            durationMs?: number;
          };
          if (reqId !== requestIdRef.current) return;
          if (json.lint) setLintReport(json.lint);
          if (json.result) setExecResult(json.result);
          if (typeof json.durationMs === "number") setWorkerDurationMs(json.durationMs);
          if (options?.animateReplay && json.result) {
            setReplayTrigger((n) => n + 1);
          }
        } catch (err) {
          if (err instanceof DOMException && err.name === "AbortError") return;
          if (reqId === requestIdRef.current) {
            setWorkerError("Network error while running Pine backtest. Please retry.");
          }
        } finally {
          if (reqId === requestIdRef.current) {
            setRunningWorker(false);
          }
        }
      })();
    },
    []
  );

  const handleMarketChange = useCallback(
    async (
      nextPoolAddress: string,
      nextTf: OhlcvTimeframe,
      overrideSource?: string,
      options?: { animateReplay?: boolean; keepGate?: boolean }
    ) => {
      const reqId = ++marketReqIdRef.current;
      setSelectedPoolAddress(nextPoolAddress);
      setTimeframe(nextTf);
      if (!options?.keepGate) {
        setGateEval(null);
        setGateError(null);
        setLastEvaluatedSource(null);
      }
      setLoadingMarket(true);
      try {
        const [ohlcvRes, basisRes] = await Promise.all([
          fetch(`/api/pools/${nextPoolAddress}/ohlcv?timeframe=${nextTf}`),
          fetch(`/api/pools/${nextPoolAddress}/basis`),
        ]);
        if (reqId !== marketReqIdRef.current) return;
        if (ohlcvRes.ok) {
          const ohlcvJson = (await ohlcvRes.json()) as { bars?: OhlcvBar[] };
          const nextBars = ohlcvJson.bars ?? [];
          setBars(nextBars);
          const nextPool =
            availablePools.find((p) => p.poolAddress === nextPoolAddress) ?? selectedPool;
          runInWorker(overrideSource ?? source, nextBars, nextPool, nextTf, {
            animateReplay: options?.animateReplay,
          });
        }
        if (basisRes.ok) {
          const basisJson = (await basisRes.json()) as BasisSnapshot;
          if (typeof basisJson.basisBps === "number") {
            setBasis(basisJson);
          }
        }
      } finally {
        if (reqId === marketReqIdRef.current) {
          setLoadingMarket(false);
        }
      }
    },
    [availablePools, runInWorker, selectedPool, source]
  );

  // Run initial evaluation / pending Terminal replay / restore memory on mount
  useEffect(() => {
    const needsFreshMarket =
      selectedPoolAddress !== initialPoolAddress || timeframe !== "1h";

    if (pendingReplay) {
      if (needsFreshMarket) {
        void handleMarketChange(selectedPoolAddress, timeframe, pendingReplay.source, {
          animateReplay: pendingReplay.autoPlay,
        });
      } else {
        runInWorker(pendingReplay.source, bars, selectedPool, timeframe, {
          animateReplay: pendingReplay.autoPlay,
        });
      }
    } else if (savedMemory) {
      if (needsFreshMarket) {
        void handleMarketChange(selectedPoolAddress, timeframe, savedMemory.source, {
          keepGate: true,
        });
      } else if (!savedMemory.execResult) {
        runInWorker(savedMemory.source, bars, selectedPool, timeframe);
      }
    } else {
      runInWorker(source, bars, selectedPool, timeframe);
    }

    return () => {
      abortRef.current?.abort();
    };
    // Run once on mount; subsequent runs triggered explicitly or on market change
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleLoadRawPoolAddress = async (addr: string) => {
    const q = addr.trim();
    if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(q)) return;
    const existing = availablePools.find((p) => p.poolAddress === q);
    if (!existing) {
      const customPool: XStockPoolConfig = {
        ticker: q.slice(0, 6),
        pairLabel: `${q.slice(0, 6)}… / USDC`,
        dex: "Raydium CLMM",
        poolAddress: q,
        quoteSymbol: "USDC",
        globalRefSymbol: q.slice(0, 6),
        tier: "secondary",
        issuer: "xStocks",
        snapshotLiquidityUsd: 0,
        snapshotVolume24hUsd: 0,
      };
      setAvailablePools((prev) => [customPool, ...prev]);
    }
    await handleMarketChange(q, timeframe);
  };

  const handleSelectSearchedPool = async (result: PoolSearchResult) => {
    const exists = availablePools.some((p) => p.poolAddress === result.poolAddress);
    if (!exists) {
      const ticker = result.baseSymbol || result.name.split("/")[0]?.trim() || result.poolAddress.slice(0, 6);
      const customPool: XStockPoolConfig = {
        ticker,
        pairLabel: result.name || `${ticker} / ${result.quoteSymbol || "USDC"}`,
        dex: "Raydium CLMM",
        poolAddress: result.poolAddress,
        quoteSymbol: result.quoteSymbol?.toUpperCase() === "SOL" ? "SOL" : "USDC",
        globalRefSymbol: ticker,
        tier: "secondary",
        issuer: "xStocks",
        snapshotLiquidityUsd: result.reserveInUsd,
        snapshotVolume24hUsd: result.volume24hUsd,
      };
      setAvailablePools((prev) => [customPool, ...prev]);
    }
    await handleMarketChange(result.poolAddress, timeframe);
  };

  const terminalSearchLayers: GlassSearchLayer[] = useMemo(() => {
    const xStocksPools = availablePools.filter((p) => (p.issuer ?? "xStocks") === "xStocks");
    const backpackPools = availablePools.filter((p) => p.issuer === "Backpack");
    const preStocksPools = availablePools.filter((p) => p.issuer === "PreStocks");
    return [
      {
        value: "xstocks",
        label: "xStocks",
        icon: <XStocksLogo className="size-3.5" />,
        items: xStocksPools.map((pool) => ({
          value: pool.poolAddress,
          label: `${pool.ticker} · ${pool.pairLabel}`,
          description: `${pool.dex} · ${pool.poolAddress.slice(0, 3)}...${pool.poolAddress.slice(-3)}`,
          badge: "xStocks",
          keywords: [pool.ticker, pool.globalRefSymbol, pool.poolAddress, "xstocks"],
        })),
      },
      {
        value: "backpack",
        label: "Backpack",
        icon: <BackpackLogo className="size-3.5" />,
        items: backpackPools.map((pool) => ({
          value: pool.poolAddress,
          label: `${pool.ticker} · ${pool.pairLabel}`,
          description: `${pool.dex} · ${pool.poolAddress.slice(0, 3)}...${pool.poolAddress.slice(-3)}`,
          badge: "Backpack",
          keywords: [pool.ticker, pool.globalRefSymbol, pool.poolAddress, "backpack"],
        })),
      },
      {
        value: "prestocks",
        label: "PreStocks",
        icon: <PreStocksLogo className="size-3.5" />,
        items: preStocksPools.map((pool) => ({
          value: pool.poolAddress,
          label: `${pool.ticker} · ${pool.pairLabel}`,
          description: `${pool.dex} · ${pool.poolAddress.slice(0, 3)}...${pool.poolAddress.slice(-3)}`,
          badge: "PreStocks",
          keywords: [pool.ticker, pool.globalRefSymbol, pool.poolAddress, "prestocks"],
        })),
      },
      {
        value: "onchain",
        label: "Onchain",
        icon: <Globe className="size-3.5 text-success" />,
        search: async (q, signal) => {
          const res = await fetch(`/api/pools?query=${encodeURIComponent(q)}`, { signal });
          const json = (await res.json()) as { pools?: PoolSearchResult[] };
          const list = (json.pools ?? []).slice(0, 8);
          for (const item of list) {
            searchCacheRef.current.set(item.poolAddress, item);
          }
          return list.map((item) => ({
            value: item.poolAddress,
            label: item.name,
            description: `${item.dexId || "solana"} · TVL $${(item.reserveInUsd / 1000).toFixed(0)}K`,
            badge: `24h $${(item.volume24hUsd / 1000).toFixed(0)}K`,
          }));
        },
      },
    ];
  }, [availablePools]);

  const handlePresetChange = (presetId: string) => {
    if (presetId === CUSTOM_PINE_PRESET_ID) {
      setSelectedPresetId(CUSTOM_PINE_PRESET_ID);
      return;
    }
    const preset = PINE_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setSelectedPresetId(preset.id);
    setImportedFileName(null);
    setSource(preset.source);
    setGateEval(null);
    setLastEvaluatedSource(null);
    runInWorker(preset.source, bars, selectedPool, timeframe, { animateReplay: true });
  };

  const handleSourceChange = (nextSource: string) => {
    setSource(nextSource);
    const activePreset = PINE_PRESETS.find((p) => p.id === selectedPresetId);
    if (activePreset && nextSource !== activePreset.source) {
      setSelectedPresetId(CUSTOM_PINE_PRESET_ID);
      if (!importedFileName) {
        setImportedFileName(null);
      }
    }
  };

  const evaluateGate = async (scriptToEvaluate: string, poolAddr = selectedPoolAddress, tf = timeframe) => {
    setEvaluatingGate(true);
    setGateError(null);
    try {
      const res = await fetch("/api/gate/evaluate", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          source: scriptToEvaluate,
          poolAddress: poolAddr,
          timeframe: tf,
        }),
      });
      if (!res.ok) {
        setGateError(
          res.status === 429
            ? "Too many Preflight checks in a short window. Wait a few seconds and retry."
            : res.status === 413
              ? "Strategy script exceeds the 32 KB size limit."
              : "Preflight evaluation failed. Check your strategy syntax and retry."
        );
        return;
      }
      const json = (await res.json()) as GateEvaluationResult;
      if (json && json.devMetrics && json.holdoutMetrics && Array.isArray(json.criteria)) {
        setGateEval(json);
        setLastEvaluatedSource(scriptToEvaluate);
      } else {
        setGateError("Received an incomplete Preflight evaluation response. Please retry.");
      }
    } catch {
      setGateError("Network error while running the Preflight Gate. Please retry.");
    } finally {
      setEvaluatingGate(false);
    }
  };

  const handleApplyPatchAndRetest = async (patchedSource: string) => {
    setSource(patchedSource);
    setSelectedPresetId(CUSTOM_PINE_PRESET_ID);
    runInWorker(patchedSource, bars, selectedPool, timeframe, { animateReplay: true });
    await evaluateGate(patchedSource);
  };

  const scriptEditedSincePass = Boolean(
    gateEval?.passed && lastEvaluatedSource !== null && source !== lastEvaluatedSource
  );

  const isCustomScript = selectedPresetId === CUSTOM_PINE_PRESET_ID;
  const presetOptions = useMemo(() => {
    const base = PINE_PRESETS.map((preset) => ({
      value: preset.id,
      label: preset.name,
      badge: preset.expectedLintStatus,
    }));
    if (isCustomScript) {
      return [
        {
          value: CUSTOM_PINE_PRESET_ID,
          label: importedFileName ? `Custom: ${importedFileName}` : "Custom Pine Script",
          badge: "Custom",
        },
        ...base,
      ];
    }
    return base;
  }, [isCustomScript, importedFileName]);

  // Live streaming KPI metrics during TradingView Bar Replay; full final metrics when idle
  const displayedPerformance = useMemo(() => {
    if (!execResult) return null;
    if (!replayProgress.active || replayProgress.currentTimestampSec === null) {
      return execResult.performance;
    }
    const cutoff = replayProgress.currentTimestampSec;
    let netProfit = 0;
    let closedTrades = 0;
    let winningTrades = 0;
    for (const t of execResult.trades) {
      if (t.exitTime <= cutoff) {
        closedTrades += 1;
        netProfit += t.pnl;
        if (t.pnl > 0) winningTrades += 1;
      }
    }
    let peak = -Infinity;
    let maxDrawdownPercent = 0;
    for (const pt of execResult.equity) {
      if (pt.time > cutoff) break;
      if (pt.equity > peak) peak = pt.equity;
      if (peak > 0) {
        const ddPct = ((peak - pt.equity) / peak) * 100;
        if (ddPct > maxDrawdownPercent) maxDrawdownPercent = ddPct;
      }
    }
    return {
      ...execResult.performance,
      netProfit,
      closedTrades,
      winRate: closedTrades > 0 ? (winningTrades / closedTrades) * 100 : 0,
      maxDrawdownPercent,
    };
  }, [execResult, replayProgress]);

  const xStocksCount = availablePools.filter((p) => (p.issuer ?? "xStocks") === "xStocks").length;
  const backpackCount = availablePools.filter((p) => p.issuer === "Backpack").length;
  const preStocksCount = availablePools.filter((p) => p.issuer === "PreStocks").length;

  return (
    <div className="min-w-0 space-y-3">
      {/* Compact 50/50 Split Row: Controls (Left 50%) + Unified 3-Metric Card (Right 50%) */}
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2 lg:items-stretch">
        {/* Left 50% Card: Equity Pool & Search (50/50 top) + Timeframe, Preset & Run (bottom) */}
        <div className="flex flex-col justify-between gap-2.5 rounded-card border border-line bg-surface p-3 shadow-card">
          {/* Top Row: 50/50 Equity Pool Select & Search Bar */}
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <MorphSelect
              label="Equity Pool"
              value={selectedPoolAddress}
              onValueChange={(next) => handleMarketChange(next, timeframe)}
              options={availablePools.map((p) => ({
                value: p.poolAddress,
                label: `${p.ticker} · ${p.pairLabel}`,
                badge: p.issuer ?? "xStocks",
              }))}
              className="w-full"
            />

            <div className="min-w-0">
              <span className="mb-1 block text-xs font-medium text-muted">
                Search equity pool
              </span>
              <GlassSearch
                compact
                layers={terminalSearchLayers}
                label="Search tokenized equity pool or paste address"
                placeholder="NVDAx, SPCX, MU, OPENAI…"
                onAction={async (item, layer) => {
                  if (layer.value === "onchain") {
                    const cached = searchCacheRef.current.get(item.value);
                    if (cached) {
                      await handleSelectSearchedPool(cached);
                      return;
                    }
                  }
                  await handleMarketChange(item.value, timeframe);
                }}
                onSubmitRaw={handleLoadRawPoolAddress}
                empty="No matching equity pools. Paste a 32–44 char pool address and press Enter."
              />
            </div>
          </div>

          {/* Bottom Row: Timeframe + Strategy Preset + Run Button */}
          <div className="flex flex-wrap items-end gap-2.5">
            <div className="w-full shrink-0 lg:w-auto">
              <span className="mb-1 block text-xs font-medium text-muted">
                Timeframe
              </span>
              <Tabs
                sound
                variant="segment"
                value={timeframe}
                onValueChange={(tf) => handleMarketChange(selectedPoolAddress, tf as OhlcvTimeframe)}
                className="w-full lg:w-auto"
              >
                <TabsList className="flex w-full items-center lg:inline-flex lg:w-auto">
                  <TabsTrigger value="5m" className="flex-1 justify-center px-2.5 py-1 text-xs lg:flex-none">5m</TabsTrigger>
                  <TabsTrigger value="15m" className="flex-1 justify-center px-2.5 py-1 text-xs lg:flex-none">15m</TabsTrigger>
                  <TabsTrigger value="1h" className="flex-1 justify-center px-2.5 py-1 text-xs lg:flex-none">1h</TabsTrigger>
                  <TabsTrigger value="1d" className="flex-1 justify-center px-2.5 py-1 text-xs lg:flex-none">1d</TabsTrigger>
                </TabsList>
              </Tabs>
            </div>

            <MorphSelect
              label="Strategy Preset"
              value={selectedPresetId}
              onValueChange={handlePresetChange}
              options={presetOptions}
              className="w-full min-w-[160px] flex-1"
            />

            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                disabled={runningWorker || loadingMarket}
                onClick={() =>
                  runInWorker(source, bars, selectedPool, timeframe, { animateReplay: true })
                }
                className="h-9 whitespace-nowrap rounded-control bg-accent px-3.5 text-xs font-semibold text-accent-ink transition hover:bg-accent-hover disabled:opacity-50"
              >
                {runningWorker
                  ? "Running…"
                  : loadingMarket
                  ? "Loading…"
                  : "Run Pine"}
              </button>
            </div>
          </div>
        </div>

        {/* Right 50% Card: Unified 3-Metric Strip (Curated Equities · Basis · Risk Floor) */}
        {headerKpis && (
          <div className="flex flex-col justify-between rounded-card border border-line bg-surface p-4">
            <div className="grid flex-1 grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-0 sm:divide-x sm:divide-line">
              <div className="flex flex-col justify-center sm:pr-4">
                <span className="text-xs font-medium text-muted">Curated equities</span>
                <div className="mt-1.5 text-2xl font-medium tracking-tight text-fg tabular-nums">
                  {headerKpis.verifiedPoolCount}
                </div>
                <div className="mt-0.5 text-[11px] leading-snug text-muted">
                  {[
                    xStocksCount > 0 ? `${xStocksCount} xStocks` : null,
                    backpackCount > 0 ? `${backpackCount} Backpack` : null,
                    preStocksCount > 0 ? `${preStocksCount} PreStocks` : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </div>
              </div>

              <div className="flex flex-col justify-center sm:px-4">
                <span className="truncate text-xs font-medium text-muted">
                  {selectedPool.ticker} basis
                </span>
                {loadingMarket ? (
                  <div className="mt-2 flex h-8 items-center">
                    <AgentProgress label="Fetching" compact />
                  </div>
                ) : (
                  <div
                    className={`mt-1.5 text-2xl font-medium tracking-tight tabular-nums ${
                      basis && basis.basisBps !== null && Math.abs(basis.basisBps) > 75
                        ? "text-danger"
                        : "text-fg"
                    }`}
                  >
                    {basis && basis.basisBps !== null
                      ? `${basis.basisBps >= 0 ? "+" : ""}${basis.basisBps.toFixed(2)} bps`
                      : "N/A"}
                  </div>
                )}
                <div
                  className={`mt-0.5 truncate text-xs font-caption ${
                    !loadingMarket && basis && basis.basisBps !== null && Math.abs(basis.basisBps) > 75
                      ? "font-medium text-danger"
                      : "text-muted"
                  }`}
                >
                  {loadingMarket
                    ? "Live Raydium vs. Pyth reference"
                    : basis && basis.basisBps !== null && Math.abs(basis.basisBps) > 75
                    ? "Exceeds ±75 bps cap · Blocked"
                    : "Within ±75 bps cap"}
                </div>
              </div>

              <div className="flex flex-col justify-center sm:pl-4">
                <span className="text-xs font-medium text-muted">Risk floor</span>
                <div className="mt-1.5 text-2xl font-medium tracking-tight text-fg tabular-nums">
                  $250K
                </div>
                <div className="mt-0.5 truncate text-xs text-muted">Min active CLMM depth</div>
              </div>
            </div>

            <div className="mt-2 flex items-center justify-between border-t border-line pt-1.5 text-[11px] text-muted">
              <span>Issuer: {selectedPool.issuer ?? "xStocks"} · {selectedPool.dex}</span>
              <span className="tabular-nums">
                {workerDurationMs !== null ? `Worker replay: ${workerDurationMs}ms` : "Worker replay: ready"}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Main Workspace Grid: Equal-Height IDE Editor (left) & Chart + Stats (right) */}
      <div className="grid min-w-0 gap-4 lg:grid-cols-12 lg:items-stretch">
        <div className="relative flex min-w-0 flex-col lg:col-span-5">
          <PineCodeEditor
            source={source}
            onChange={handleSourceChange}
            lintReport={lintReport}
            compileErrors={execResult?.compileErrors ?? []}
            presetName={
              isCustomScript
                ? importedFileName ?? "Custom Pine Script"
                : PINE_PRESETS.find((p) => p.id === selectedPresetId)?.name
            }
            onImportFile={(content, fileName) => {
              const cleanName = fileName.replace(/\.(pine|txt)$/i, "");
              setImportedFileName(cleanName);
              setSelectedPresetId(CUSTOM_PINE_PRESET_ID);
              setSource(content);
              setGateEval(null);
              setGateError(null);
              setLastEvaluatedSource(null);
              runInWorker(content, bars, selectedPool, timeframe, { animateReplay: true });
            }}
          />
        </div>

        {/* Chart & Backtest Metrics */}
        <div className="flex min-w-0 flex-col justify-between gap-3 lg:col-span-7">
          <TemperChart
            ticker={selectedPool.ticker}
            pairLabel={selectedPool.pairLabel}
            bars={bars}
            series={execResult?.series ?? []}
            trades={execResult?.trades ?? []}
            basis={basis}
            replayTrigger={replayTrigger}
            onReplayProgress={setReplayProgress}
          />

          {workerError && (
            <div className="rounded-control border border-danger/30 bg-danger-bg px-3 py-2 text-xs text-danger">
              {workerError}
            </div>
          )}

          {/* Strategy Performance Summary (ticks live during Bar Replay) */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-line bg-surface p-3">
              <div className="flex items-center justify-between text-[11px] uppercase text-muted">
                <span>Net Profit</span>
                {replayProgress.active && (
                  <span className="size-1.5 animate-pulse rounded-full bg-accent" />
                )}
              </div>
              <div
                className={`mt-1 text-base font-semibold tabular-nums ${
                  (displayedPerformance?.netProfit ?? 0) >= 0
                    ? "text-emerald-300"
                    : "text-rose-300"
                }`}
              >
                {displayedPerformance
                  ? `${displayedPerformance.netProfit >= 0 ? "+" : ""}$${displayedPerformance.netProfit.toFixed(2)}`
                  : "—"}
              </div>
            </div>
            <div className="rounded-xl border border-line bg-surface p-3">
              <div className="text-[11px] uppercase text-muted">Closed Trades</div>
              <div className="mt-1 text-base font-semibold text-fg tabular-nums">
                {displayedPerformance ? displayedPerformance.closedTrades : "—"}
              </div>
            </div>
            <div className="rounded-xl border border-line bg-surface p-3">
              <div className="text-[11px] uppercase text-muted">Win Rate</div>
              <div className="mt-1 text-base font-semibold text-sky-300 tabular-nums">
                {displayedPerformance
                  ? `${displayedPerformance.winRate.toFixed(1)}%`
                  : "—"}
              </div>
            </div>
            <div className="rounded-xl border border-line bg-surface p-3">
              <div className="text-[11px] uppercase text-muted">Max Drawdown</div>
              <div className="mt-1 text-base font-semibold text-amber-300 tabular-nums">
                {displayedPerformance
                  ? `${displayedPerformance.maxDrawdownPercent.toFixed(2)}%`
                  : "—"}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Unified Horizontal BeUI Tabs Analysis Dock (Eliminates scattered cards; <= 10 rows enforced) */}
      <div className="min-w-0 rounded-card border border-line bg-surface p-4 shadow-card sm:p-5">
        <Tabs value={dockTab} onValueChange={(v) => setDockTab(v as "gate" | "shadow")} sound variant="segment" className="space-y-4">
          <TabsList className="flex w-full flex-nowrap justify-start gap-1 overflow-x-auto rounded-2xl p-1 [scrollbar-width:none] [-webkit-overflow-scrolling:touch]">
            <TabsTrigger value="gate" className="shrink-0 gap-1.5 whitespace-nowrap px-3 py-1.5 text-xs">
              <span
                className={`h-2 w-2 shrink-0 rounded-full ${
                  gateEval?.passed && !scriptEditedSincePass
                    ? "bg-success"
                    : gateEval
                    ? "bg-danger"
                    : "bg-muted"
                }`}
              />
              Preflight Gate
            </TabsTrigger>
            <TabsTrigger value="shadow" className="shrink-0 gap-1.5 whitespace-nowrap px-3 py-1.5 text-xs">
              <span className="h-2 w-2 shrink-0 rounded-full bg-preview" />
              Shadow &amp; Webhook
            </TabsTrigger>
          </TabsList>

          <TabsContent value="gate">
            <PreFlightGatePanel
              evaluation={gateEval}
              evaluating={evaluatingGate}
              errorMessage={gateError}
              scriptEditedSincePass={scriptEditedSincePass}
              onRunGate={() => evaluateGate(source)}
              onApplyPatchAndRetest={handleApplyPatchAndRetest}
            />
          </TabsContent>

          <TabsContent value="shadow">
            <ShadowWebhookPanel
              source={source}
              ticker={selectedPool.ticker}
              poolAddress={selectedPoolAddress}
              timeframe={timeframe}
              strategyName={
                isCustomScript
                  ? importedFileName ?? "Custom Pine Strategy"
                  : PINE_PRESETS.find((p) => p.id === selectedPresetId)?.name ?? "Custom Pine Strategy"
              }
              latestPriceUsd={bars[bars.length - 1]?.close ?? basis?.solanaPoolPriceUsd ?? 133.5}
              basisBps={basis?.basisBps ?? 0}
              gateEval={gateEval}
              scriptEditedSincePass={scriptEditedSincePass}
            />
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}
