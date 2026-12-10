"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { BasisSnapshot, GateEvaluationResult, OhlcvBar, OhlcvTimeframe, XStockPoolConfig } from "@temper/core";
import { lintPineScript, type LintReport } from "@temper/core/linter";
import {
  PINE_PRESETS,
  type PineCandle,
  type PineExecutionResult,
} from "@temper/core/pine";
import type { PineWorkerRequest, PineWorkerResponse } from "../workers/pine.worker";
import { TemperChart } from "./TemperChart";
import { PineCodeEditor } from "./PineCodeEditor";
import { ClmmDepthPanel } from "./ClmmDepthPanel";
import { PreFlightGatePanel } from "./PreFlightGatePanel";
import { RiskFirewallPanel } from "./RiskFirewallPanel";
import { ShadowWebhookPanel } from "./ShadowWebhookPanel";
import { MorphSelect } from "./motion/morph-select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "./motion/tabs";
import { MotionPagination } from "./motion/pagination";

interface PineTerminalProps {
  pools: XStockPoolConfig[];
  initialPoolAddress: string;
  initialBars: OhlcvBar[];
  initialBasis: BasisSnapshot;
}

export function PineTerminal({
  pools,
  initialPoolAddress,
  initialBars,
  initialBasis,
}: PineTerminalProps) {
  const [selectedPoolAddress, setSelectedPoolAddress] = useState(initialPoolAddress);
  const [timeframe, setTimeframe] = useState<OhlcvTimeframe>("15m");
  const [fillsPage, setFillsPage] = useState(1);
  const [selectedPresetId, setSelectedPresetId] = useState(PINE_PRESETS[0]!.id);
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
  const [evaluatingGate, setEvaluatingGate] = useState(false);
  const [lastEvaluatedSource, setLastEvaluatedSource] = useState<string | null>(null);

  const workerRef = useRef<Worker | null>(null);
  const requestIdRef = useRef(0);

  const selectedPool = useMemo(
    () => pools.find((p) => p.poolAddress === selectedPoolAddress) ?? pools[0]!,
    [pools, selectedPoolAddress]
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
    setSelectedPoolAddress(nextPoolAddress);
    setFillsPage(1);
    setTimeframe(nextTf);
    setGateEval(null);
    setLastEvaluatedSource(null);
    setLoadingMarket(true);
    try {
      const [ohlcvRes, basisRes] = await Promise.all([
        fetch(`/api/pools/${nextPoolAddress}/ohlcv?timeframe=${nextTf}`),
        fetch(`/api/pools/${nextPoolAddress}/basis`),
      ]);
      const ohlcvJson = (await ohlcvRes.json()) as { bars?: OhlcvBar[] };
      const basisJson = (await basisRes.json()) as BasisSnapshot;
      const nextBars = ohlcvJson.bars ?? [];
      setBars(nextBars);
      setBasis(basisJson);

      const nextPool = pools.find((p) => p.poolAddress === nextPoolAddress) ?? selectedPool;
      runInWorker(source, nextBars, nextPool, nextTf);
    } finally {
      setLoadingMarket(false);
    }
  };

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
      const json = (await res.json()) as GateEvaluationResult;
      setGateEval(json);
      setLastEvaluatedSource(scriptToEvaluate);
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


  return (
    <div className="space-y-6">
      {/* Control Bar */}
      <div className="flex flex-wrap items-end justify-between gap-4 rounded-card border border-line bg-surface p-4 shadow-card">
        <div className="flex flex-wrap items-end gap-3">
          <MorphSelect
            label="xStocks Pool (Solana Onchain Telemetry)"
            value={selectedPoolAddress}
            onValueChange={(next) => handleMarketChange(next, timeframe)}
            options={pools.map((p) => ({
              value: p.poolAddress,
              label: `${p.ticker} · ${p.pairLabel}`,
              badge: p.tier === "primary" ? "Primary" : "Sec",
            }))}
            className="w-56"
          />

          <div>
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
                <TabsTrigger value="15m" className="px-3 py-1 text-xs">15m</TabsTrigger>
                <TabsTrigger value="1h" className="px-3 py-1 text-xs">1h</TabsTrigger>
                <TabsTrigger value="1d" className="px-3 py-1 text-xs">1d</TabsTrigger>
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
            className="w-64"
          />
        </div>

        <div className="flex items-center gap-3">
          {workerDurationMs !== null && (
            <span className="font-mono text-xs text-muted tabular-nums">
              Worker replay: {workerDurationMs}ms
            </span>
          )}
          <button
            type="button"
            disabled={runningWorker || loadingMarket}
            onClick={() => runInWorker(source, bars, selectedPool, timeframe)}
            className="h-9 rounded-control bg-accent px-4 text-xs font-semibold text-accent-ink transition hover:bg-accent-hover disabled:opacity-50"
          >
            {runningWorker
              ? "Running in Worker..."
              : loadingMarket
              ? "Loading Bars..."
              : "Run Pine in Web Worker"}
          </button>
        </div>
      </div>

      {/* Main Workspace Grid: Equal-Height IDE Editor (left) & Chart + Stats (right) */}
      <div className="grid gap-5 lg:grid-cols-12 lg:items-stretch">
        <div className="flex flex-col lg:col-span-5">
          <PineCodeEditor
            source={source}
            onChange={setSource}
            lintReport={lintReport}
            compileErrors={execResult?.compileErrors ?? []}
            presetName={PINE_PRESETS.find((p) => p.id === selectedPresetId)?.name}
          />
        </div>

        {/* Chart & Backtest Metrics */}
        <div className="flex flex-col justify-between gap-4 lg:col-span-7">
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
      <div className="rounded-card border border-line bg-surface p-4 shadow-card sm:p-5">
        <Tabs defaultValue="gate" sound variant="segment" className="space-y-4">
          <TabsList className="w-full justify-start overflow-x-auto">
            <TabsTrigger value="gate" className="gap-2">
              <span
                className={`h-2 w-2 rounded-full ${
                  gateEval?.passed && !scriptEditedSincePass
                    ? "bg-success"
                    : gateEval
                    ? "bg-danger"
                    : "bg-muted"
                }`}
              />
              Pre-Flight Gate (7-Point)
            </TabsTrigger>
            <TabsTrigger value="fills" className="gap-2">
              Simulated Fills
              <span className="rounded-full bg-surface-2 px-1.5 py-0.5 font-mono text-[10px] text-muted">
                {execResult?.trades.length ?? 0}
              </span>
            </TabsTrigger>
            <TabsTrigger value="depth">CLMM Depth &amp; Auto-TWAP</TabsTrigger>
            <TabsTrigger value="firewall" className="gap-2">
              <span
                className={`h-2 w-2 rounded-full ${
                  gateEval?.passed && !scriptEditedSincePass
                    ? "bg-success"
                    : "bg-warn"
                }`}
              />
              Risk Firewall &amp; Memo v2
            </TabsTrigger>
            <TabsTrigger value="shadow" className="gap-2">
              <span className="h-2 w-2 rounded-full bg-preview" />
              Shadow &amp; Webhook
            </TabsTrigger>
          </TabsList>

          <TabsContent value="gate">
            <PreFlightGatePanel
              evaluation={gateEval}
              evaluating={evaluatingGate}
              scriptEditedSincePass={scriptEditedSincePass}
              onRunGate={() => evaluateGate(source)}
              onApplyPatchAndRetest={handleApplyPatchAndRetest}
            />
          </TabsContent>

          <TabsContent value="fills">
            {!execResult || execResult.trades.length === 0 ? (
              <div className="rounded-control border border-line bg-bg-soft p-6 text-center text-xs text-muted">
                No closed simulated fills on the current window yet. Run Pine in Web Worker or switch timeframe.
              </div>
            ) : (
              (() => {
                const ordered = [...execResult.trades].reverse();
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
                    <div className="overflow-x-auto rounded-control border border-line">
                      <table className="w-full text-left text-xs">
                        <thead className="border-b border-line bg-bg-soft text-[11px] uppercase text-muted">
                          <tr>
                            <th className="px-4 py-2.5">Side</th>
                            <th className="px-4 py-2.5">Entry UTC</th>
                            <th className="px-4 py-2.5 text-right">Entry Px</th>
                            <th className="px-4 py-2.5 text-right">Exit Px</th>
                            <th className="px-4 py-2.5 text-right">PnL</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-line">
                          {pageRows.map((t, idx) => (
                            <tr key={`${t.id}-${idx}`} className="hover:bg-surface-2/60">
                              <td className="px-4 py-2.5 font-mono font-semibold uppercase text-success">
                                {t.direction}
                              </td>
                              <td className="px-4 py-2.5 font-mono text-muted">
                                {new Date(t.entryTime * 1000)
                                  .toISOString()
                                  .slice(0, 16)
                                  .replace("T", " ")}
                              </td>
                              <td className="px-4 py-2.5 text-right font-mono text-fg tabular-nums">
                                ${t.entryPrice.toFixed(2)}
                              </td>
                              <td className="px-4 py-2.5 text-right font-mono text-fg tabular-nums">
                                ${t.exitPrice.toFixed(2)}
                              </td>
                              <td
                                className={`px-4 py-2.5 text-right font-mono font-medium tabular-nums ${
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

          <TabsContent value="depth">
            <ClmmDepthPanel
              poolAddress={selectedPoolAddress}
              ticker={selectedPool.ticker}
            />
          </TabsContent>

          <TabsContent value="firewall">
            <RiskFirewallPanel
              source={source}
              poolAddress={selectedPoolAddress}
              gateEval={gateEval}
              scriptEditedSincePass={scriptEditedSincePass}
            />
          </TabsContent>

          <TabsContent value="shadow">
            <ShadowWebhookPanel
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
