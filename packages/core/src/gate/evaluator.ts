import { createHash, createHmac, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import type { OhlcvBar, OhlcvTimeframe } from "../market-data/types.js";
import { classifyMarketRegime } from "../market-data/basis.js";
import { findVerifiedPool } from "../market-data/registry.js";
import { computeMedianWeekdayVolume, estimateBarSlippageBps } from "../clmm/depth.js";
import { lintPineScript } from "../linter/rules.js";
import { runPineBacktest } from "../pine/runner.js";
import { DEFAULT_PINE_TIMEOUT_MS, runPineBacktestSandboxed } from "../pine/sandbox.js";
import type { PineExecutionResult, PineCandle } from "../pine/types.js";
import {
  DEFAULT_GATE_THRESHOLDS,
  type EvaluateGateInput,
  type GateCriterionResult,
  type GateEvaluationResult,
  type GatePass,
  type GateThresholds,
  type GateWindowMetrics,
  type PinePatchDiff,
} from "./types.js";

const GATE_PASS_TTL_MS = 24 * 60 * 60 * 1000;
const HEX_64_RE = /^[a-f0-9]{64}$/i;

// Per-process unpredictable fallback key if GATE_PASS_SIGNING_SECRET is not set in local dev.
const globalSigning = globalThis as typeof globalThis & {
  __temperGateSigningFallback?: string;
};

function getGatePassSigningSecret(override?: string): string {
  const explicit = override?.trim();
  if (explicit) return explicit;
  const envSecret =
    process.env.GATE_PASS_SIGNING_SECRET?.trim() ||
    process.env.TEMPER_BOT_ENCRYPTION_KEY?.trim() ||
    "";
  if (envSecret.length >= 32) return envSecret;
  if (envSecret && process.env.NODE_ENV !== "production") return envSecret;
  if (process.env.NODE_ENV === "production" && process.env.NEXT_PHASE !== "phase-production-build") {
    throw new Error(
      "GATE_PASS_SIGNING_SECRET (or TEMPER_BOT_ENCRYPTION_KEY, >= 32 chars) must be set in production."
    );
  }
  if (!globalSigning.__temperGateSigningFallback) {
    globalSigning.__temperGateSigningFallback = randomBytes(32).toString("hex");
  }
  return globalSigning.__temperGateSigningFallback;
}

export function sha256Hex(input: string): string {
  return createHash("sha256").update(input, "utf8").digest("hex");
}

export function signGatePass(
  pass: Omit<GatePass, "signature">,
  secretOverride?: string
): string {
  const payload = [
    pass.id,
    pass.scriptSha256,
    pass.poolAddress,
    pass.thresholdsFingerprint,
    pass.issuedAt,
    pass.expiresAt,
    pass.status,
  ].join("|");
  return createHmac("sha256", getGatePassSigningSecret(secretOverride))
    .update(payload, "utf8")
    .digest("hex");
}

export function computeThresholdsFingerprint(thresholds: GateThresholds): string {
  const canonical = JSON.stringify({
    devSplitRatio: thresholds.devSplitRatio,
    maxLintErrors: thresholds.maxLintErrors,
    minTradesExecuted: thresholds.minTradesExecuted,
    maxDrawdownPct: thresholds.maxDrawdownPct,
    maxAvgSlippageDragBps: thresholds.maxAvgSlippageDragBps,
    minPoolLiquidityUsd: thresholds.minPoolLiquidityUsd,
    maxClosedMarketTradeSharePct: thresholds.maxClosedMarketTradeSharePct,
    maxWeekendLossSharePct: thresholds.maxWeekendLossSharePct,
    maxBasisBreachRatePct: thresholds.maxBasisBreachRatePct,
    maxBasisBps: thresholds.maxBasisBps,
  });
  return sha256Hex(canonical);
}

export function splitDevHoldout(
  bars: OhlcvBar[],
  devRatio = 0.7
): { devBars: OhlcvBar[]; holdoutBars: OhlcvBar[] } {
  const splitIdx = Math.max(1, Math.min(bars.length - 1, Math.floor(bars.length * devRatio)));
  return {
    devBars: bars.slice(0, splitIdx),
    holdoutBars: bars.slice(splitIdx),
  };
}

function toPineCandles(bars: OhlcvBar[]): PineCandle[] {
  return bars.map((b) => ({
    time: b.timestampSec,
    open: b.open,
    high: b.high,
    low: b.low,
    close: b.close,
    volume: b.volumeUsd,
  }));
}

function summarizeWindowFromSim(
  sim: PineExecutionResult,
  bars: OhlcvBar[],
  medianWeekdayVol: number,
  anchorBasisBps: number,
  maxBasisBps: number,
  timeframe: OhlcvTimeframe = "1h"
): GateWindowMetrics {

  const barMap = new Map<number, OhlcvBar>();
  for (const b of bars) {
    barMap.set(b.timestampSec, b);
  }

  let totalSlippageBps = 0;
  let totalAbsLoss = 0;
  let weekendAbsLoss = 0;
  let closedMarketEntries = 0;
  let basisBreachCount = 0;

  for (const trade of sim.trades) {
    const entryBar = barMap.get(trade.entryTime) ?? bars[0];
    const effectiveRegime = entryBar
      ? classifyMarketRegime(entryBar.timestampSec, timeframe)
      : "US_MARKET_HOURS";

    if (entryBar) {
      totalSlippageBps += estimateBarSlippageBps(
        { ...entryBar, regime: effectiveRegime },
        medianWeekdayVol
      );
      if (effectiveRegime !== "US_MARKET_HOURS") {
        closedMarketEntries += 1;
      }
      // Evaluate live cross-venue basis against maxBasisBps; during off-hours also check real bar-to-bar open gap dislocation
      const barIdx = bars.findIndex((b) => b.timestampSec === entryBar.timestampSec);
      const prevClose = barIdx > 0 ? bars[barIdx - 1]!.close : entryBar.open;
      const offHoursGapBps =
        effectiveRegime !== "US_MARKET_HOURS" && prevClose > 0
          ? (Math.abs(entryBar.open - prevClose) / prevClose) * 10_000
          : 0;
      if (Math.abs(anchorBasisBps) > maxBasisBps || offHoursGapBps > maxBasisBps) {
        basisBreachCount += 1;
      }
    }

    if (trade.pnl < 0) {
      const loss = Math.abs(trade.pnl);
      totalAbsLoss += loss;
      if (effectiveRegime === "WEEKEND_CLOSED") {
        weekendAbsLoss += loss;
      }
    }
  }

  const tradeCount = sim.trades.length;
  const avgSlippageDragBps =
    tradeCount > 0 ? Number((totalSlippageBps / tradeCount).toFixed(2)) : 0;
  const closedMarketTradeSharePct =
    tradeCount > 0 ? Number(((closedMarketEntries / tradeCount) * 100).toFixed(2)) : 0;
  const weekendLossSharePct =
    totalAbsLoss > 0 ? Number(((weekendAbsLoss / totalAbsLoss) * 100).toFixed(2)) : 0;
  const basisBreachRatePct =
    tradeCount > 0 ? Number(((basisBreachCount / tradeCount) * 100).toFixed(2)) : 0;

  return {
    barCount: bars.length,
    closedTrades: sim.performance?.closedTrades ?? tradeCount,
    netProfit: Number((sim.performance?.netProfit ?? 0).toFixed(2)),
    winRate: Number((sim.performance?.winRate ?? 0).toFixed(2)),
    maxDrawdownPercent: Number((sim.performance?.maxDrawdownPercent ?? 0).toFixed(2)),
    avgSlippageDragBps,
    closedMarketTradeSharePct,
    weekendLossSharePct,
    basisBreachRatePct,
  };
}

function evaluateWindow(
  source: string,
  bars: OhlcvBar[],
  medianWeekdayVol: number,
  anchorBasisBps: number,
  maxBasisBps: number,
  symbol: string,
  timeframe: OhlcvTimeframe = "1h"
): GateWindowMetrics {
  const candles = toPineCandles(bars);
  const sim = runPineBacktest(source, candles, {
    symbol,
    timeframe,
    timezone: "UTC",
    currency: "USDC",
  });
  return summarizeWindowFromSim(sim, bars, medianWeekdayVol, anchorBasisBps, maxBasisBps, timeframe);
}

async function evaluateWindowSandboxed(
  source: string,
  bars: OhlcvBar[],
  medianWeekdayVol: number,
  anchorBasisBps: number,
  maxBasisBps: number,
  symbol: string,
  timeframe: OhlcvTimeframe = "1h",
  timeoutMs: number = DEFAULT_PINE_TIMEOUT_MS
): Promise<GateWindowMetrics> {
  const candles = toPineCandles(bars);
  const sim = await runPineBacktestSandboxed(
    source,
    candles,
    {
      symbol,
      timeframe,
      timezone: "UTC",
      currency: "USDC",
    },
    timeoutMs
  );
  return summarizeWindowFromSim(sim, bars, medianWeekdayVol, anchorBasisBps, maxBasisBps, timeframe);
}

export function hasSessionVolumeFilter(source: string): boolean {
  const hasSessionGuard =
    /\b(in_us_session|inUsSession)\b/i.test(source) ||
    (/\bhour\s*\(/.test(source) && /\bdayofweek\b/.test(source));
  const hasVolumeFloor =
    /\b(vol_floor|volFloor)\b/i.test(source) ||
    /(?:ta\.)?sma\s*\(\s*volume\b/.test(source);
  return hasSessionGuard && hasVolumeFloor;
}

function detectPineMajorVersion(source: string): number {
  const match = source.match(/\/\/@version\s*=\s*(\d+)/);
  if (!match?.[1]) return 5;
  const parsed = Number.parseInt(match[1], 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 5;
}

function splitTrailingLineComment(line: string): { code: string; comment: string } {
  let inSingle = false;
  let inDouble = false;
  for (let i = 0; i < line.length - 1; i++) {
    const ch = line[i];
    if (ch === "'" && !inDouble && line[i - 1] !== "\\") inSingle = !inSingle;
    else if (ch === '"' && !inSingle && line[i - 1] !== "\\") inDouble = !inDouble;
    else if (!inSingle && !inDouble && ch === "/" && line[i + 1] === "/") {
      return { code: line.slice(0, i).trimEnd(), comment: " " + line.slice(i) };
    }
  }
  return { code: line.trimEnd(), comment: "" };
}

function patchIfConditionLine(line: string): string {
  const { code, comment } = splitTrailingLineComment(line);

  // Handle point-in-time crossover on `if` condition lines
  // on both Pine v5/v6 (`ta.crossover`) and Pine v4 (`crossover`).
  const crossoverMatch = code.match(
    /^(\s*if\s+)(?:ta\.)?crossover\(\s*([^,]+?)\s*,\s*([^)]+?)\s*\)(.*)$/
  );
  if (crossoverMatch) {
    return `${crossoverMatch[1]}${crossoverMatch[2]} > ${crossoverMatch[3]} and strategy.position_size == 0${crossoverMatch[4].trimEnd()} and in_us_session and volume > vol_floor${comment}`;
  }

  // Wrap compound `or` conditions in parentheses so `and` does not bind tighter than `or`.
  const condMatch = code.match(/^(\s*if\s+)(.+)$/);
  if (condMatch) {
    const indentAndIf = condMatch[1]!;
    const condExpr = condMatch[2]!.trim();
    const wrapped = /\bor\b/.test(condExpr) ? `(${condExpr})` : condExpr;
    return `${indentAndIf}${wrapped} and in_us_session and volume > vol_floor${comment}`;
  }

  return `${code} and in_us_session and volume > vol_floor${comment}`;
}

function patchWhenEntryLine(line: string): string | null {
  const { code, comment } = splitTrailingLineComment(line);
  // Match `when = <expr>` before a comma or closing paren of `strategy.entry(...)`
  const whenMatch = code.match(/(\bwhen\s*=\s*)([^,)]+)([,)])/);
  if (!whenMatch) return null;
  const expr = whenMatch[2]!.trim();
  const guardedExpr = `(${expr}) and in_us_session and volume > vol_floor`;
  return (
    code.slice(0, whenMatch.index!) +
    `${whenMatch[1]}${guardedExpr}${whenMatch[3]}` +
    code.slice(whenMatch.index! + whenMatch[0].length) +
    comment
  );
}

export function applySessionVolumeFilterDiff(source: string): PinePatchDiff | null {
  if (hasSessionVolumeFilter(source)) {
    return null;
  }

  const pineVersion = detectPineMajorVersion(source);
  const lines = source.split(/\r?\n/);

  const patchedLines = [...lines];
  const patchedIndices: number[] = [];
  const patchedPreviewLines: string[] = [];

  // 1. Patch ALL `if ...` blocks guarding a `strategy.entry(` (handles multi-entry Long + Short scripts)
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i] ?? "";
    if (/^\s*if\b/.test(line)) {
      const next1 = lines[i + 1] ?? "";
      const next2 = lines[i + 2] ?? "";
      // Only inspect indented body lines immediately following `if`
      const ifIndent = line.match(/^(\s*)/)?.[1]?.length ?? 0;
      const isIndentedBody = (candidate: string) => {
        if (!candidate.trim()) return false;
        const ind = candidate.match(/^(\s*)/)?.[1]?.length ?? 0;
        return ind > ifIndent;
      };
      const hasEntryOnLine = /\bstrategy\.entry\s*\(/.test(line);
      const hasEntryInBody =
        (isIndentedBody(next1) && /\bstrategy\.entry\s*\(/.test(next1)) ||
        (isIndentedBody(next1) && isIndentedBody(next2) && /\bstrategy\.entry\s*\(/.test(next2));

      if (hasEntryOnLine || hasEntryInBody) {
        // Avoid double-patching if the entry line itself is a single-line `if cond` + `strategy.entry`
        const updated = hasEntryOnLine
          ? patchWhenEntryLine(line) ?? patchIfConditionLine(line)
          : patchIfConditionLine(line);
        patchedLines[i] = updated;
        patchedIndices.push(i);
        patchedPreviewLines.push(`+ ${updated.trim()}`);
      }
    }
  }

  // 2. Also patch standalone `strategy.entry(..., when = <cond>)` calls not already inside a patched `if` block
  const patchedIfSet = new Set(patchedIndices);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i] ?? "";
    if (!/\bstrategy\.entry\s*\(/.test(line)) continue;
    if (/^\s*\/\//.test(line)) continue;
    if (patchedIfSet.has(i) || patchedIfSet.has(i - 1) || patchedIfSet.has(i - 2)) continue;
    const updated = patchWhenEntryLine(line);
    if (updated) {
      patchedLines[i] = updated;
      patchedIndices.push(i);
      patchedPreviewLines.push(`+ ${updated.trim()}`);
    }
  }

  if (patchedIndices.length === 0) {
    return null;
  }

  // Insert `vol_floor` and `in_us_session` once at top-level scope (0 indentation)
  // immediately before the first entry block so all patched entries can reference them.
  let insertIdx = Math.min(...patchedIndices);
  while (insertIdx > 0 && /^\s+\S/.test(lines[insertIdx] ?? "")) {
    insertIdx -= 1;
  }

  const volExpr = pineVersion < 5 ? "sma(volume, 20) * 0.35" : "ta.sma(volume, 20) * 0.35";
  const addedLines = [
    `vol_floor = ${volExpr}`,
    'in_us_session = dayofweek(time, "UTC") != dayofweek.saturday and dayofweek(time, "UTC") != dayofweek.sunday and (timeframe.isdaily or (hour(time, "UTC") >= 14 and hour(time, "UTC") < 21))',
  ];

  const nextLines = [
    ...patchedLines.slice(0, insertIdx),
    ...addedLines,
    ...patchedLines.slice(insertIdx),
  ];

  return {
    title: "3-Line US Session + Volume Floor Filter",
    summary:
      "Restricts all entries to active weekday US market hours (14:00–21:00 UTC Mon–Fri, or weekday daily bars) with volume above 35% of the 20-bar average.",
    addedLines: [
      ...addedLines,
      ...patchedPreviewLines,
    ],
    patchedSource: nextLines.join("\n"),
  };
}

export function evaluatePreFlightGate(input: EvaluateGateInput): GateEvaluationResult {
  const thresholds: GateThresholds = {
    ...DEFAULT_GATE_THRESHOLDS,
    ...input.thresholds,
  };
  const nowMs = input.nowMs ?? Date.now();
  const pool = findVerifiedPool(input.poolAddress);
  const poolLiquidityUsd = input.poolLiquidityUsd ?? pool?.snapshotLiquidityUsd ?? 0;
  const anchorBasisBps = input.basisBps ?? 18;
  const symbol = pool?.pairLabel ?? "xStock/USDC";
  const { devBars, holdoutBars } = splitDevHoldout(input.bars, thresholds.devSplitRatio);
  const medianWeekdayVol = computeMedianWeekdayVolume(input.bars);
  const timeframe = input.timeframe ?? "1h";

  const devMetrics = evaluateWindow(
    input.source,
    devBars,
    medianWeekdayVol,
    anchorBasisBps,
    thresholds.maxBasisBps,
    symbol,
    timeframe
  );
  const holdoutMetrics = evaluateWindow(
    input.source,
    holdoutBars,
    medianWeekdayVol,
    anchorBasisBps,
    thresholds.maxBasisBps,
    symbol,
    timeframe
  );

  return finalizePreFlightGate(input, thresholds, nowMs, poolLiquidityUsd, devMetrics, holdoutMetrics);
}

/**
 * Async server-side Pre-Flight Gate that runs both 70% dev and 30% holdout Pine backtests
 * inside timeout-bounded `worker_threads` sandboxes (F-12).
 */
export async function evaluatePreFlightGateAsync(
  input: EvaluateGateInput,
  timeoutMs: number = DEFAULT_PINE_TIMEOUT_MS
): Promise<GateEvaluationResult> {
  const thresholds: GateThresholds = {
    ...DEFAULT_GATE_THRESHOLDS,
    ...input.thresholds,
  };
  const nowMs = input.nowMs ?? Date.now();
  const pool = findVerifiedPool(input.poolAddress);
  const poolLiquidityUsd = input.poolLiquidityUsd ?? pool?.snapshotLiquidityUsd ?? 0;
  const anchorBasisBps = input.basisBps ?? 18;
  const symbol = pool?.pairLabel ?? "xStock/USDC";
  const { devBars, holdoutBars } = splitDevHoldout(input.bars, thresholds.devSplitRatio);
  const medianWeekdayVol = computeMedianWeekdayVolume(input.bars);
  const timeframe = input.timeframe ?? "1h";

  const [devMetrics, holdoutMetrics] = await Promise.all([
    evaluateWindowSandboxed(
      input.source,
      devBars,
      medianWeekdayVol,
      anchorBasisBps,
      thresholds.maxBasisBps,
      symbol,
      timeframe,
      timeoutMs
    ),
    evaluateWindowSandboxed(
      input.source,
      holdoutBars,
      medianWeekdayVol,
      anchorBasisBps,
      thresholds.maxBasisBps,
      symbol,
      timeframe,
      timeoutMs
    ),
  ]);

  return finalizePreFlightGate(input, thresholds, nowMs, poolLiquidityUsd, devMetrics, holdoutMetrics);
}

function finalizePreFlightGate(
  input: EvaluateGateInput,
  thresholds: GateThresholds,
  nowMs: number,
  poolLiquidityUsd: number,
  devMetrics: GateWindowMetrics,
  holdoutMetrics: GateWindowMetrics
): GateEvaluationResult {
  const scriptSha256 = sha256Hex(input.source);
  const thresholdsFingerprint = computeThresholdsFingerprint(thresholds);
  const lint = lintPineScript(input.source);

  const criteria: GateCriterionResult[] = [
    {
      id: "STATIC_LINT_ERRORS",
      label: "Static Lint Errors",
      passed: lint.errorCount <= thresholds.maxLintErrors,
      actual: lint.errorCount,
      threshold: thresholds.maxLintErrors,
      operator: "==",
      unit: "errors",
    },
    {
      id: "MIN_TRADES_EXECUTED",
      label: "Unseen Holdout Closed Trades",
      passed: holdoutMetrics.closedTrades >= thresholds.minTradesExecuted,
      actual: holdoutMetrics.closedTrades,
      threshold: thresholds.minTradesExecuted,
      operator: ">=",
      unit: "trades",
    },
    {
      id: "MAX_DRAWDOWN_PCT",
      label: "Unseen Holdout Max Drawdown",
      passed: holdoutMetrics.maxDrawdownPercent <= thresholds.maxDrawdownPct,
      actual: holdoutMetrics.maxDrawdownPercent,
      threshold: thresholds.maxDrawdownPct,
      operator: "<=",
      unit: "%",
    },
    {
      id: "MAX_AVG_SLIPPAGE_DRAG_BPS",
      label: "Avg CLMM Slippage Drag",
      passed: holdoutMetrics.avgSlippageDragBps <= thresholds.maxAvgSlippageDragBps,
      actual: holdoutMetrics.avgSlippageDragBps,
      threshold: thresholds.maxAvgSlippageDragBps,
      operator: "<=",
      unit: "bps",
    },
    {
      id: "MIN_POOL_LIQUIDITY_USD",
      label: "Pool Liquidity Floor",
      passed: poolLiquidityUsd >= thresholds.minPoolLiquidityUsd,
      actual: poolLiquidityUsd,
      threshold: thresholds.minPoolLiquidityUsd,
      operator: ">=",
      unit: "USD",
    },
    {
      id: "MAX_CLOSED_MARKET_TRADE_SHARE_PCT",
      label: "Closed-Market Trade Exposure",
      passed: holdoutMetrics.closedMarketTradeSharePct <= thresholds.maxClosedMarketTradeSharePct,
      actual: holdoutMetrics.closedMarketTradeSharePct,
      threshold: thresholds.maxClosedMarketTradeSharePct,
      operator: "<=",
      unit: "%",
    },
    {
      id: "MAX_BASIS_BREACH_RATE_PCT",
      label: "Basis Spread Breach Rate",
      passed: holdoutMetrics.basisBreachRatePct <= thresholds.maxBasisBreachRatePct,
      actual: holdoutMetrics.basisBreachRatePct,
      threshold: thresholds.maxBasisBreachRatePct,
      operator: "<=",
      unit: "%",
    },
  ];

  const passed = criteria.every((c) => c.passed);
  const diagnosis: string[] = [];

  if (!passed) {
    if (lint.errorCount > 0) {
      diagnosis.push(
        `Static Risk Linter detected ${lint.errorCount} blocking error(s) (e.g., lookahead bias).`
      );
    }
    if (holdoutMetrics.closedMarketTradeSharePct > thresholds.maxClosedMarketTradeSharePct) {
      diagnosis.push(
        `${holdoutMetrics.closedMarketTradeSharePct}% of unseen holdout entries executed while Nasdaq/NYSE was closed (limit: ${thresholds.maxClosedMarketTradeSharePct}%), exposing fills to thin AMM depth and unanchored basis drift.`
      );
    }
    if (holdoutMetrics.avgSlippageDragBps > thresholds.maxAvgSlippageDragBps) {
      diagnosis.push(
        `Holdout average CLMM slippage drag reached ${holdoutMetrics.avgSlippageDragBps} bps (limit: ${thresholds.maxAvgSlippageDragBps} bps) due to low-liquidity entries.`
      );
    }
    if (holdoutMetrics.basisBreachRatePct > thresholds.maxBasisBreachRatePct) {
      diagnosis.push(
        `${holdoutMetrics.basisBreachRatePct}% of holdout entries breached the ±${thresholds.maxBasisBps} bps cross-venue basis cap.`
      );
    }
    if (holdoutMetrics.closedTrades < thresholds.minTradesExecuted) {
      diagnosis.push("Zero closed trades executed in the 30% unseen holdout window.");
    }
    if (poolLiquidityUsd < thresholds.minPoolLiquidityUsd) {
      diagnosis.push(
        `Pool liquidity ($${poolLiquidityUsd.toLocaleString()}) is below the $${thresholds.minPoolLiquidityUsd.toLocaleString()} floor.`
      );
    }
  }

  const needsSessionVolumeFix =
    holdoutMetrics.closedMarketTradeSharePct > thresholds.maxClosedMarketTradeSharePct ||
    holdoutMetrics.weekendLossSharePct > thresholds.maxWeekendLossSharePct ||
    holdoutMetrics.avgSlippageDragBps > thresholds.maxAvgSlippageDragBps ||
    holdoutMetrics.basisBreachRatePct > thresholds.maxBasisBreachRatePct ||
    holdoutMetrics.maxDrawdownPercent > thresholds.maxDrawdownPct;

  const suggestedPatch =
    !passed && lint.errorCount === 0 && needsSessionVolumeFix
      ? applySessionVolumeFilterDiff(input.source)
      : null;

  let gatePass: GatePass | null = null;
  if (passed) {
    const unsignedPass: Omit<GatePass, "signature"> = {
      id: `gp_${randomUUID()}`,
      scriptSha256,
      poolAddress: input.poolAddress,
      thresholdsFingerprint,
      issuedAt: new Date(nowMs).toISOString(),
      expiresAt: new Date(nowMs + GATE_PASS_TTL_MS).toISOString(),
      status: "ACTIVE",
    };
    gatePass = {
      ...unsignedPass,
      signature: signGatePass(unsignedPass),
    };
  }

  return {
    passed,
    status: passed ? "PASS" : "FAIL",
    poolAddress: input.poolAddress,
    scriptSha256,
    thresholdsFingerprint,
    thresholds,
    lint,
    devMetrics,
    holdoutMetrics,
    criteria,
    diagnosis,
    suggestedPatch,
    gatePass,
  };
}

export function verifyGatePass(
  pass: GatePass | null | undefined,
  source: string,
  poolAddress: string,
  thresholdsFingerprint: string,
  nowMs = Date.now()
): { valid: boolean; reason?: string } {
  if (!pass) {
    return { valid: false, reason: "Missing Gate Pass — run the Preflight Gate first." };
  }
  if (pass.status !== "ACTIVE") {
    return { valid: false, reason: "Gate Pass is not active." };
  }
  if (typeof pass.signature !== "string" || !HEX_64_RE.test(pass.signature)) {
    return { valid: false, reason: "Missing or malformed Gate Pass signature." };
  }
  const expectedSig = signGatePass(pass);
  const sigBuf = Buffer.from(pass.signature, "hex");
  const expectedBuf = Buffer.from(expectedSig, "hex");
  if (sigBuf.length !== expectedBuf.length || !timingSafeEqual(sigBuf, expectedBuf)) {
    return { valid: false, reason: "Invalid or tampered Gate Pass signature." };
  }
  if (Date.parse(pass.expiresAt) <= nowMs) {
    return { valid: false, reason: "Gate Pass expired (24h TTL) — re-run the Preflight Gate to mint a fresh pass." };
  }
  if (pass.poolAddress !== poolAddress) {
    return { valid: false, reason: "Pool address mismatch" };
  }
  if (pass.thresholdsFingerprint !== thresholdsFingerprint) {
    return { valid: false, reason: "Thresholds fingerprint mismatch" };
  }
  const currentSha = sha256Hex(source);
  if (pass.scriptSha256 !== currentSha) {
    return { valid: false, reason: "Pine script SHA-256 changed after gate approval" };
  }
  return { valid: true };
}
