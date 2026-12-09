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
import { ClmmDepthPanel } from "./ClmmDepthPanel";
import { PreFlightGatePanel } from "./PreFlightGatePanel";
import { RiskFirewallPanel } from "./RiskFirewallPanel";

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
  const [timeframe, setTimeframe] = useState<OhlcvTimeframe>("1h");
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
    setTimeframe(nextTf);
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

  const lines = useMemo(() => source.split(/\r?\n/), [source]);
  const lineSeverityMap = useMemo(() => {
    const map = new Map<number, "ERROR" | "WARN">();
    for (const d of lintReport.diagnostics) {
      const existing = map.get(d.line);
      if (!existing || d.severity === "ERROR") {
        map.set(d.line, d.severity);
      }
    }
    return map;
  }, [lintReport]);

  return (
    <div className="space-y-6">
      {/* Control Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-900/60 p-4">
        <div className="flex flex-wrap items-center gap-3">
          <div>
            <label className="mb-1 block text-[11px] uppercase tracking-wider text-slate-400">
              xStocks Pool (Solana Onchain Telemetry)
            </label>
            <select
              value={selectedPoolAddress}
              onChange={(e) => handleMarketChange(e.target.value, timeframe)}
              className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-sm text-white focus:border-sky-500 focus:outline-none"
            >
              {pools.map((p) => (
                <option key={p.poolAddress} value={p.poolAddress}>
                  {p.ticker} · {p.pairLabel}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-[11px] uppercase tracking-wider text-slate-400">
              Timeframe
            </label>
            <div className="flex overflow-hidden rounded-lg border border-slate-700 bg-slate-950">
              {(["15m", "1h", "1d"] as OhlcvTimeframe[]).map((tf) => (
                <button
                  key={tf}
                  type="button"
                  onClick={() => handleMarketChange(selectedPoolAddress, tf)}
                  className={`px-3 py-1.5 text-xs font-medium transition ${
                    timeframe === tf
                      ? "bg-sky-600 text-white"
                      : "text-slate-400 hover:bg-slate-800 hover:text-white"
                  }`}
                >
                  {tf}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="mb-1 block text-[11px] uppercase tracking-wider text-slate-400">
              Strategy Preset
            </label>
            <select
              value={selectedPresetId}
              onChange={(e) => handlePresetChange(e.target.value)}
              className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-sm text-white focus:border-sky-500 focus:outline-none"
            >
              {PINE_PRESETS.map((preset) => (
                <option key={preset.id} value={preset.id}>
                  {preset.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {workerDurationMs !== null && (
            <span className="font-mono text-xs text-slate-400">
              Worker replay: {workerDurationMs}ms
            </span>
          )}
          <button
            type="button"
            disabled={runningWorker || loadingMarket}
            onClick={() => runInWorker(source, bars, selectedPool, timeframe)}
            className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-emerald-500 disabled:opacity-50"
          >
            {runningWorker
              ? "Running in Worker..."
              : loadingMarket
              ? "Loading Bars..."
              : "Run Pine in Web Worker"}
          </button>
        </div>
      </div>

      {/* Main Workspace Grid: Editor + Linter (left) & Chart (right) */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-5">
          {/* Pine Script Editor */}
          <div className="overflow-hidden rounded-xl border border-slate-800 bg-[#090d16]">
            <div className="flex items-center justify-between border-b border-slate-800 px-4 py-2.5">
              <span className="text-xs font-medium text-slate-200">
                Pine Script v1–v6 Editor (OpenPineScript)
              </span>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                  lintReport.blocksLiveGate
                    ? "border border-rose-500/40 bg-rose-500/15 text-rose-300"
                    : lintReport.warningCount > 0
                    ? "border border-amber-500/40 bg-amber-500/15 text-amber-300"
                    : "border border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                }`}
              >
                {lintReport.blocksLiveGate
                  ? `GATE BLOCKED (${lintReport.errorCount} ERROR)`
                  : lintReport.warningCount > 0
                  ? `${lintReport.warningCount} WARN`
                  : "LINT CLEAN"}
              </span>
            </div>

            <div className="flex max-h-[340px] overflow-auto font-mono text-xs">
              <div className="select-none border-r border-slate-800 bg-slate-950/70 py-3 text-right text-slate-500">
                {lines.map((_, i) => {
                  const lineNum = i + 1;
                  const sev = lineSeverityMap.get(lineNum);
                  return (
                    <div
                      key={lineNum}
                      className={`px-2.5 leading-5 ${
                        sev === "ERROR"
                          ? "bg-rose-500/20 font-bold text-rose-300"
                          : sev === "WARN"
                          ? "bg-amber-500/20 font-bold text-amber-300"
                          : ""
                      }`}
                    >
                      {lineNum}
                    </div>
                  );
                })}
              </div>
              <textarea
                value={source}
                onChange={(e) => setSource(e.target.value)}
                spellCheck={false}
                rows={Math.max(14, lines.length)}
                className="w-full resize-none bg-transparent p-3 font-mono text-xs leading-5 text-slate-100 focus:outline-none"
              />
            </div>
          </div>

          {/* Static Pine Risk Linter Diagnostics */}
          <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-4">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                Static Pine Risk Linter
              </h3>
              <span className="text-xs text-slate-400">
                {lintReport.diagnostics.length} diagnostic(s)
              </span>
            </div>

            {lintReport.diagnostics.length === 0 ? (
              <div className="rounded-lg border border-emerald-500/20 bg-emerald-500/5 p-3 text-xs text-emerald-300">
                Zero lookahead, repainting, intrabar, or unbounded-risk issues detected.
              </div>
            ) : (
              <div className="space-y-2.5">
                {lintReport.diagnostics.map((d, idx) => (
                  <div
                    key={`${d.ruleId}-${d.line}-${idx}`}
                    className={`rounded-lg border p-3 text-xs ${
                      d.severity === "ERROR"
                        ? "border-rose-500/30 bg-rose-500/10"
                        : "border-amber-500/30 bg-amber-500/10"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`font-mono font-semibold ${
                          d.severity === "ERROR" ? "text-rose-300" : "text-amber-300"
                        }`}
                      >
                        [{d.severity}] {d.ruleId}
                      </span>
                      <span className="font-mono text-[11px] text-slate-400">
                        Line {d.line}:{d.column}
                      </span>
                    </div>
                    <p className="mt-1 text-slate-200">{d.message}</p>
                    <p className="mt-1 text-[11px] text-slate-400">Fix: {d.suggestion}</p>
                  </div>
                ))}
              </div>
            )}

            {execResult && execResult.compileErrors.length > 0 && (
              <div className="mt-3 rounded-lg border border-rose-500/40 bg-rose-950/40 p-3 text-xs text-rose-200">
                <div className="font-semibold">OpenPineScript Compile Error</div>
                {execResult.compileErrors.map((e, i) => (
                  <div key={i} className="mt-1 font-mono">
                    {e.line ? `L${e.line}: ` : ""}
                    {e.message}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Chart & Backtest Metrics */}
        <div className="space-y-4 lg:col-span-7">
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
            <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-3">
              <div className="text-[11px] uppercase text-slate-400">Net Profit</div>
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
            <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-3">
              <div className="text-[11px] uppercase text-slate-400">Closed Trades</div>
              <div className="mt-1 text-base font-semibold text-white">
                {execResult?.performance ? execResult.performance.closedTrades : "—"}
              </div>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-3">
              <div className="text-[11px] uppercase text-slate-400">Win Rate</div>
              <div className="mt-1 text-base font-semibold text-sky-300">
                {execResult?.performance
                  ? `${execResult.performance.winRate.toFixed(1)}%`
                  : "—"}
              </div>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-3">
              <div className="text-[11px] uppercase text-slate-400">Max Drawdown</div>
              <div className="mt-1 text-base font-semibold text-amber-300">
                {execResult?.performance
                  ? `${execResult.performance.maxDrawdownPercent.toFixed(2)}%`
                  : "—"}
              </div>
            </div>
          </div>

          {/* Simulated Trades Table */}
          {execResult && execResult.trades.length > 0 && (
            <div className="overflow-hidden rounded-xl border border-slate-800 bg-slate-900/50">
              <div className="flex items-center justify-between border-b border-slate-800 px-4 py-2.5 text-xs">
                <span className="font-medium text-white">
                  Simulated Fills ({execResult.trades.length})
                </span>
                <span className="text-slate-400">Solana Onchain Telemetry</span>
              </div>
              <div className="max-h-48 overflow-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-800 text-[11px] uppercase text-slate-400">
                    <tr>
                      <th className="px-4 py-2">Side</th>
                      <th className="px-4 py-2">Entry UTC</th>
                      <th className="px-4 py-2 text-right">Entry Px</th>
                      <th className="px-4 py-2 text-right">Exit Px</th>
                      <th className="px-4 py-2 text-right">PnL</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {execResult.trades.slice(-8).map((t, idx) => (
                      <tr key={`${t.id}-${idx}`} className="hover:bg-slate-800/40">
                        <td className="px-4 py-2 font-medium uppercase text-emerald-300">
                          {t.direction}
                        </td>
                        <td className="px-4 py-2 font-mono text-slate-400">
                          {new Date(t.entryTime * 1000).toISOString().slice(0, 16).replace("T", " ")}
                        </td>
                        <td className="px-4 py-2 text-right font-mono text-slate-200">
                          ${t.entryPrice.toFixed(2)}
                        </td>
                        <td className="px-4 py-2 text-right font-mono text-slate-200">
                          ${t.exitPrice.toFixed(2)}
                        </td>
                        <td
                          className={`px-4 py-2 text-right font-mono ${
                            t.pnl >= 0 ? "text-emerald-300" : "text-rose-300"
                          }`}
                        >
                          {t.pnl >= 0 ? "+" : ""}${t.pnl.toFixed(2)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Phase 3: CLMM Depth Ladder & Dual-Window Pre-Flight Gate */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-5">
          <ClmmDepthPanel poolAddress={selectedPoolAddress} ticker={selectedPool.ticker} />
        </div>
        <div className="lg:col-span-7">
          <PreFlightGatePanel
            evaluation={gateEval}
            evaluating={evaluatingGate}
            scriptEditedSincePass={scriptEditedSincePass}
            onRunGate={() => evaluateGate(source)}
            onApplyPatchAndRetest={handleApplyPatchAndRetest}
          />
        </div>
      </div>

      {/* Phase 4: 24/7 Pre-Trade Risk Firewall & Solana Memo Receipt */}
      <RiskFirewallPanel
        source={source}
        poolAddress={selectedPoolAddress}
        gateEval={gateEval}
        scriptEditedSincePass={scriptEditedSincePass}
      />
    </div>
  );
}
