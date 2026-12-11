import type { LintReport } from "../linter/types.js";

export interface GateThresholds {
  devSplitRatio: number;
  maxLintErrors: number;
  minTradesExecuted: number;
  maxDrawdownPct: number;
  maxAvgSlippageDragBps: number;
  minPoolLiquidityUsd: number;
  maxClosedMarketTradeSharePct: number;
  maxWeekendLossSharePct: number;
  maxBasisBreachRatePct: number;
  maxBasisBps: number;
}

export const DEFAULT_GATE_THRESHOLDS: GateThresholds = {
  devSplitRatio: 0.7,
  maxLintErrors: 0,
  minTradesExecuted: 1,
  maxDrawdownPct: 15.0,
  maxAvgSlippageDragBps: 75,
  minPoolLiquidityUsd: 250_000,
  maxClosedMarketTradeSharePct: 25.0,
  maxWeekendLossSharePct: 40.0,
  maxBasisBreachRatePct: 10.0,
  maxBasisBps: 75,
};

export interface GateCriterionResult {
  id:
    | "STATIC_LINT_ERRORS"
    | "MIN_TRADES_EXECUTED"
    | "MAX_DRAWDOWN_PCT"
    | "MAX_AVG_SLIPPAGE_DRAG_BPS"
    | "MIN_POOL_LIQUIDITY_USD"
    | "MAX_CLOSED_MARKET_TRADE_SHARE_PCT"
    | "MAX_WEEKEND_LOSS_SHARE_PCT"
    | "MAX_BASIS_BREACH_RATE_PCT";
  label: string;
  passed: boolean;
  actual: number;
  threshold: number;
  operator: "<=" | ">=" | "==";
  unit: string;
}

export interface GateWindowMetrics {
  barCount: number;
  closedTrades: number;
  netProfit: number;
  winRate: number;
  maxDrawdownPercent: number;
  avgSlippageDragBps: number;
  closedMarketTradeSharePct: number;
  weekendLossSharePct: number;
  basisBreachRatePct: number;
}

export interface GatePass {
  id: string;
  scriptSha256: string;
  poolAddress: string;
  thresholdsFingerprint: string;
  issuedAt: string;
  expiresAt: string;
  status: "ACTIVE";
  /** Server-side HMAC-SHA256 hex digest preventing client-side forgery. */
  signature: string;
}

export interface PinePatchDiff {
  title: string;
  summary: string;
  addedLines: string[];
  patchedSource: string;
}

export interface GateEvaluationResult {
  passed: boolean;
  status: "PASS" | "FAIL";
  poolAddress: string;
  scriptSha256: string;
  thresholdsFingerprint: string;
  thresholds: GateThresholds;
  lint: LintReport;
  devMetrics: GateWindowMetrics;
  holdoutMetrics: GateWindowMetrics;
  criteria: GateCriterionResult[];
  diagnosis: string[];
  suggestedPatch: PinePatchDiff | null;
  gatePass: GatePass | null;
}

export interface EvaluateGateInput {
  source: string;
  bars: import("../market-data/types.js").OhlcvBar[];
  poolAddress: string;
  timeframe?: import("../market-data/types.js").OhlcvTimeframe;
  poolLiquidityUsd?: number;
  basisBps?: number;
  thresholds?: Partial<GateThresholds>;
  nowMs?: number;
}
