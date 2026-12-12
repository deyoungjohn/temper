"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { BasisSnapshot, GateEvaluationResult, OhlcvBar, OhlcvTimeframe, PoolSearchResult, XStockPoolConfig } from "@temper/core";
import { Activity, Globe, Layers, ShieldCheck } from "lucide-react";
import { BackpackLogo, PreStocksLogo, XStocksLogo } from "@/components/brand/issuer-logos";
import { GlassSearch, type GlassSearchLayer } from "./ui/glass-search";
import { lintPineScript, type LintReport } from "@temper/core/linter";
import {
  PINE_PRESETS,
  type PineCandle,
  type PineExecutionResult,
} from "@temper/core/pine";
import type { PineWorkerRequest, PineWorkerResponse } from "../workers/pine.worker";
import { TemperChart } from "./TemperChart";
import { PineCodeEditor } from "./PineCodeEditor";
import { PreFlightGatePanel } from "./PreFlightGatePanel";
import { ShadowWebhookPanel } from "./ShadowWebhookPanel";
import { DeployLiveBotPanel } from "./DeployLiveBotPanel";
import { MorphSelect } from "./motion/morph-select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "./motion/tabs";
import { MotionPagination } from "./motion/pagination";
import { AgentProgress } from "./motion/agent-progress";
import { formatHumanDateTime } from "@/lib/ui-labels";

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

function formatTradePrice(px: number): string {
  if (!Number.isFinite(px) || px === 0) return "$0.00";
  return `$${px.toFixed(2)}`;
}

export function PineTerminal({
  pools,
  initialPoolAddress,
  initialBars,
  initialBasis,
  headerKpis,
}: PineTerminalProps) {
  const [availablePools, setAvailablePools] = useState<XStockPoolConfig[]>(pools);
  const [selectedPoolAddress, setSelectedPoolAddress] = useState(initialPoolAddress);
  const searchCacheRef = useRef<Map<string, PoolSearchResult>>(new Map());
  const [timeframe, setTimeframe] = useState<OhlcvTimeframe>("1h");
  const [fillsPage, setFillsPage] = useState(1);
  const [selectedPresetId, setSelectedPresetId] = useState(PINE_PRESETS[0]!.id);
  const [importedFileName, setImportedFileName] = useState<string | null>(null);
  const [source, setSource] = useState(PINE_PRESETS[0]!.source);

  const [bars, setBars] = useState<OhlcvBar[]>(initialBars);
  const [basis, setBasis] = useState<BasisSnapshot | null>(initialBasis);
  const [loadingMarket, setLoadingMarket] = useState(false);

  const [lintReport, setLintReport] = useState<LintReport>(() =>
    lintPineScript(PINE_PRESETS[0]!.source)
  );
  const [execResult, setExecResult] = useState<PineExecutionResult | null>(null);
  const [runningWorker, setRunningWorker] = useState(false);
  const [workerDurationMs, setWorkerDurationMs] = useState<number | null>(null);
  const [gateEval, setGateEval] = useState<GateEvaluationResult | null>(null);
  const [gateError, setGateError] = useState<string | null>(null);
  const [evaluatingGate, setEvaluatingGate] = useState(false);
  const [lastEvaluatedSource, setLastEvaluatedSource] = useState<string | null>(null);

  const workerRef = useRef<Worker | null>(null);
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

  const runInWorker = useCallback(
    (scriptSource: string, ohlcvBars: OhlcvBar[], pool: XStockPoolConfig, tf: OhlcvTimeframe) => {
      if (!workerRef.current || ohlcvBars.length === 0) return;
      const reqId = ++requestIdRef.current;
      setRunningWorker(true);

      const candles: PineCandle[] = ohlcvBars.map((b) => ({
        time: b.timestampSec,
        open: b.open,
        high: b.high,
        low: b.low,
        close: b.close,
        volume: b.volumeUsd,
      }));

      const payload: PineWorkerRequest = {
        id: reqId,
        source: scriptSource,
        candles,
        options: {
          symbol: pool.pairLabel,
          timeframe: tf,
          timezone: "UTC",
          currency: "USDC",
        },
      };
      workerRef.current.postMessage(payload);
    },
    []
  );

  // Initialize Web Worker
  useEffect(() => {
    const worker = new Worker(new URL("../workers/pine.worker.ts", import.meta.url));
    workerRef.current = worker;

    worker.onmessage = (event: MessageEvent<PineWorkerResponse>) => {
      const { id, lint, result, durationMs } = event.data;
      if (id !== requestIdRef.current) return;
      setLintReport(lint);
      setExecResult(result);
      setWorkerDurationMs(durationMs);
      setRunningWorker(false);
    };

    runInWorker(source, bars, selectedPool, timeframe);

    return () => {
      worker.terminate();
      workerRef.current = null;
    };
    // Run once on mount; subsequent runs triggered explicitly or on market change
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleMarketChange = async (nextPoolAddress: string, nextTf: OhlcvTimeframe) => {
    const reqId = ++marketReqIdRef.current;
    setSelectedPoolAddress(nextPoolAddress);
    setFillsPage(1);
    setTimeframe(nextTf);
    setGateEval(null);
    setGateError(null);
    setLastEvaluatedSource(null);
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
        const nextPool = availablePools.find((p) => p.poolAddress === nextPoolAddress) ?? selectedPool;
        runInWorker(source, nextBars, nextPool, nextTf);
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
  };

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
    const preset = PINE_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setSelectedPresetId(preset.id);
    setSource(preset.source);
    setGateEval(null);
    setLastEvaluatedSource(null);
    runInWorker(preset.source, bars, selectedPool, timeframe);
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
    runInWorker(patchedSource, bars, selectedPool, timeframe);
    await evaluateGate(patchedSource);
  };

  const scriptEditedSincePass = Boolean(
    gateEval?.passed && lastEvaluatedSource !== null && source !== lastEvaluatedSource
  );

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
              <span className="mb-1 block text-[11px] font-medium uppercase tracking-wider text-muted">
                Search Equity Pool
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
            <div className="shrink-0">
              <span className="mb-1 block text-[11px] font-medium uppercase tracking-wider text-muted">
                Timeframe
              </span>
              <Tabs
                sound
                variant="segment"
                value={timeframe}
                onValueChange={(tf) => handleMarketChange(selectedPoolAddress, tf as OhlcvTimeframe)}
              >
                <TabsList>
                  <TabsTrigger value="15m" className="px-2.5 py-1 text-xs">15m</TabsTrigger>
                  <TabsTrigger value="1h" className="px-2.5 py-1 text-xs">1h</TabsTrigger>
                  <TabsTrigger value="1d" className="px-2.5 py-1 text-xs">1d</TabsTrigger>
                </TabsList>
              </Tabs>
            </div>

            <MorphSelect
              label="Strategy Preset"
              value={selectedPresetId}
              onValueChange={handlePresetChange}
              options={PINE_PRESETS.map((preset) => ({
                value: preset.id,
                label: preset.name,
                badge: preset.expectedLintStatus,
              }))}
              className="min-w-[160px] flex-1"
            />

            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                disabled={runningWorker || loadingMarket}
                onClick={() => runInWorker(source, bars, selectedPool, timeframe)}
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
          <div className="flex flex-col justify-between rounded-card border border-line bg-surface p-3 shadow-card">
            <div className="grid flex-1 grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-0 sm:divide-x sm:divide-line">
              <div className="flex flex-col justify-center sm:pr-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-medium text-muted">Curated Equities</span>
                  <span className="flex size-6 shrink-0 items-center justify-center rounded-control border border-line bg-surface-2 text-muted">
                    <Layers className="size-3" aria-hidden="true" />
                  </span>
                </div>
                <div className="mt-1.5 text-2xl font-semibold tracking-tight text-fg tabular-nums">
                  {headerKpis.verifiedPoolCount}
                </div>
                <div className="mt-0.5 truncate text-[11px] text-muted">
                  {[
                    xStocksCount > 0 ? `${xStocksCount} xStocks` : null,
                    backpackCount > 0 ? `${backpackCount} Backpack` : null,
                    preStocksCount > 0 ? `${preStocksCount} PreStocks` : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </div>
              </div>

              <div className="flex flex-col justify-center sm:px-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-[11px] font-medium text-muted">
                    {selectedPool.ticker} Basis
                  </span>
                  <span className="flex size-6 shrink-0 items-center justify-center rounded-control border border-line bg-surface-2 text-muted">
                    <Activity className="size-3" aria-hidden="true" />
                  </span>
                </div>
                {loadingMarket ? (
                  <div className="mt-2 flex h-8 items-center">
                    <AgentProgress label="Fetching" compact />
                  </div>
                ) : (
                  <div
                    className={`mt-1.5 text-2xl font-semibold tracking-tight tabular-nums ${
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
                  className={`mt-0.5 truncate text-[11px] font-caption ${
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

              <div className="flex flex-col justify-center sm:pl-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-medium text-muted">Risk Floor</span>
                  <span className="flex size-6 shrink-0 items-center justify-center rounded-control border border-line bg-surface-2 text-muted">
                    <ShieldCheck className="size-3" aria-hidden="true" />
                  </span>
                </div>
                <div className="mt-1.5 text-2xl font-semibold tracking-tight text-fg tabular-nums">
                  $250K
                </div>
                <div className="mt-0.5 truncate text-[11px] text-muted">Min active CLMM depth</div>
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
            onChange={setSource}
            lintReport={lintReport}
            compileErrors={execResult?.compileErrors ?? []}
            presetName={
              importedFileName ??
              PINE_PRESETS.find((p) => p.id === selectedPresetId)?.name
            }
            onImportFile={(content, fileName) => {
              setImportedFileName(fileName.replace(/\.(pine|txt)$/i, ""));
              setSource(content);
              setGateEval(null);
              setGateError(null);
              setLastEvaluatedSource(null);
              runInWorker(content, bars, selectedPool, timeframe);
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
          />

          {/* Strategy Performance Summary */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-line bg-surface p-3">
              <div className="text-[11px] uppercase text-muted">Net Profit</div>
              <div
                className={`mt-1 text-base font-semibold ${
                  (execResult?.performance?.netProfit ?? 0) >= 0
                    ? "text-emerald-300"
                    : "text-rose-300"
                }`}
              >
                {execResult?.performance
                  ? `${execResult.performance.netProfit >= 0 ? "+" : ""}$${execResult.performance.netProfit.toFixed(2)}`
                  : "—"}
              </div>
            </div>
            <div className="rounded-xl border border-line bg-surface p-3">
              <div className="text-[11px] uppercase text-muted">Closed Trades</div>
              <div className="mt-1 text-base font-semibold text-fg">
                {execResult?.performance ? execResult.performance.closedTrades : "—"}
              </div>
            </div>
            <div className="rounded-xl border border-line bg-surface p-3">
              <div className="text-[11px] uppercase text-muted">Win Rate</div>
              <div className="mt-1 text-base font-semibold text-sky-300">
                {execResult?.performance
                  ? `${execResult.performance.winRate.toFixed(1)}%`
                  : "—"}
              </div>
            </div>
            <div className="rounded-xl border border-line bg-surface p-3">
              <div className="text-[11px] uppercase text-muted">Max Drawdown</div>
              <div className="mt-1 text-base font-semibold text-amber-300">
                {execResult?.performance
                  ? `${execResult.performance.maxDrawdownPercent.toFixed(2)}%`
                  : "—"}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Unified Horizontal BeUI Tabs Analysis Dock (Eliminates scattered cards; <= 10 rows enforced) */}
      <div className="min-w-0 rounded-card border border-line bg-surface p-4 shadow-card sm:p-5">
        <Tabs defaultValue="gate" sound variant="segment" className="space-y-4">
          <TabsList className="flex w-full flex-wrap justify-start gap-1 rounded-2xl p-1">
            <TabsTrigger value="gate" className="gap-1.5 px-3 py-1.5 text-xs">
              <span
                className={`h-2 w-2 rounded-full ${
                  gateEval?.passed && !scriptEditedSincePass
                    ? "bg-success"
                    : gateEval
                    ? "bg-danger"
                    : "bg-muted"
                }`}
              />
              Preflight Gate
            </TabsTrigger>
            <TabsTrigger value="fills" className="gap-1.5 px-3 py-1.5 text-xs">
              Simulated Fills
              <span className="rounded-full bg-surface-2 px-1.5 py-0.5 text-[10px] text-muted">
                {execResult?.trades.length ?? 0}
              </span>
            </TabsTrigger>
            <TabsTrigger value="automate" className="gap-1.5 px-3 py-1.5 text-xs">
              <span className="h-2 w-2 rounded-full bg-accent" />
              Automated Trading
            </TabsTrigger>
            <TabsTrigger value="shadow" className="gap-1.5 px-3 py-1.5 text-xs">
              <span className="h-2 w-2 rounded-full bg-preview" />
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

          <TabsContent value="fills">
            {!execResult || execResult.trades.length === 0 ? (
              <div className="rounded-control border border-line bg-bg-soft p-6 text-center text-xs text-muted">
                No closed simulated fills on the current window yet. Run Pine or switch timeframe.
              </div>
            ) : (
              (() => {
                const ordered = execResult.trades.toReversed();
                const pageSize = 10;
                const safePage = Math.min(
                  fillsPage,
                  Math.max(1, Math.ceil(ordered.length / pageSize))
                );
                const pageRows = ordered.slice(
                  (safePage - 1) * pageSize,
                  safePage * pageSize
                );
                return (
                  <div className="space-y-3">
                    <div
                      tabIndex={0}
                      role="region"
                      aria-label="Simulated trade fills"
                      className="overflow-x-auto rounded-control border border-line"
                    >
                      <table className="w-full text-left text-xs">
                        <caption className="sr-only">Simulated trade fills</caption>
                        <thead className="border-b border-line bg-bg-soft text-[11px] uppercase text-muted">
                          <tr>
                            <th scope="col" className="px-4 py-2.5">Side</th>
                            <th scope="col" className="px-4 py-2.5">Entry UTC</th>
                            <th scope="col" className="px-4 py-2.5 text-right">Entry Px</th>
                            <th scope="col" className="px-4 py-2.5 text-right">Exit Px</th>
                            <th scope="col" className="px-4 py-2.5 text-right">PnL</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-line">
                          {pageRows.map((t, idx) => (
                            <tr key={`${t.id}-${idx}`} className="hover:bg-surface-2/60">
                              <td className="px-4 py-2.5 font-semibold uppercase text-success">
                                {t.direction}
                              </td>
                              <td className="px-4 py-2.5 text-muted">
                                {formatHumanDateTime(t.entryTime * 1000)}
                              </td>
                              <td className="px-4 py-2.5 text-right text-fg tabular-nums">
                                {formatTradePrice(t.entryPrice)}
                              </td>
                              <td className="px-4 py-2.5 text-right text-fg tabular-nums">
                                {formatTradePrice(t.exitPrice)}
                              </td>
                              <td
                                className={`px-4 py-2.5 text-right font-medium tabular-nums ${
                                  t.pnl >= 0 ? "text-success" : "text-danger"
                                }`}
                              >
                                {t.pnl >= 0 ? "+" : ""}${t.pnl.toFixed(2)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    <MotionPagination
                      page={safePage}
                      totalItems={ordered.length}
                      pageSize={pageSize}
                      onPageChange={setFillsPage}
                    />
                  </div>
                );
              })()
            )}
          </TabsContent>

          <TabsContent value="automate">
            <DeployLiveBotPanel
              source={source}
              strategyName={
                importedFileName ??
                PINE_PRESETS.find((p) => p.id === selectedPresetId)?.name ??
                "Custom Pine Strategy"
              }
              ticker={selectedPool.ticker}
              poolAddress={selectedPoolAddress}
              timeframe={timeframe}
              gateEval={gateEval}
              scriptEditedSincePass={scriptEditedSincePass}
              lintBlocked={lintReport.blocksLiveGate}
            />
          </TabsContent>

          <TabsContent value="shadow">
            <ShadowWebhookPanel
              source={source}
              ticker={selectedPool.ticker}
              poolAddress={selectedPoolAddress}
              timeframe={timeframe}
              strategyName={PINE_PRESETS.find((p) => p.id === selectedPresetId)?.name ?? "Custom Pine Strategy"}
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
