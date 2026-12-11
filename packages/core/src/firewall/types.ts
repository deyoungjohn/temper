import type { AutoTwapPlan } from "../clmm/types.js";

export type ExecutionMode = "AUTO" | "ASK";

export interface RiskPolicy {
  maxBasisBps: number;
  maxSlippageBps: number;
  minPoolLiquidityUsd: number;
  maxTradeNotionalUsd: number;
  dailyLossLimitUsd: number;
  allowlistedMints: string[];
}

export type FirewallBlockReason =
  | "GATE_PASS_MISSING"
  | "GATE_PASS_EXPIRED"
  | "GATE_PASS_SCRIPT_MISMATCH"
  | "GATE_PASS_POOL_MISMATCH"
  | "GATE_PASS_THRESHOLDS_MISMATCH"
  | "MINT_NOT_ALLOWLISTED"
  | "POOL_LIQUIDITY_TOO_LOW"
  | "BASIS_SPREAD_BREACH"
  | "MAX_NOTIONAL_EXCEEDED"
  | "DAILY_KILL_SWITCH_TRIGGERED";

export interface TradeSignal {
  strategyId: string;
  poolAddress: string;
  inputMint: string;
  outputMint: string;
  direction: "BUY" | "SELL";
  notionalUsd: number;
  signalPriceUsd: number;
  simulatedPriceUsd: number;
  mode: ExecutionMode;
  source: string;
  thresholdsFingerprint: string;
}

export interface LiveMarketSnapshot {
  poolLiquidityUsd: number;
  basisBps: number;
  estimatedSlippageBps: number;
  dailyRealizedLossUsd: number;
  nowMs?: number;
}

export interface BlockedTradeRecord {
  id: string;
  timestamp: string;
  strategyId: string;
  poolAddress: string;
  direction: "BUY" | "SELL";
  notionalUsd: number;
  reason: FirewallBlockReason;
  detail: string;
  basisBps: number;
  estimatedSlippageBps: number;
  savedByFirewall: true;
}

export interface FirewallViolation {
  reason: FirewallBlockReason;
  detail: string;
}

export interface FirewallDecision {
  allowed: boolean;
  reason?: FirewallBlockReason;
  detail?: string;
  violations?: FirewallViolation[];
  twapPlan?: AutoTwapPlan;
  blockedRecord?: BlockedTradeRecord;
}
