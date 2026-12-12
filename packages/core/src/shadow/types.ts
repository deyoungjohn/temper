import type { GateCriterionResult, GatePass } from "../gate/types.js";
import type { FirewallDecision } from "../firewall/types.js";

export interface ShadowComparisonInput {
  ticker: string;
  side: "buy" | "sell";
  requestedQty: number;
  executedQty: number;
  pineBarClosePx: number;
  simulatedClmmFillPx: number;
  actualJupiterFillPx: number;
  simulatedStatus: "FILLED" | "BLOCKED";
  actualStatus: "FILLED" | "BLOCKED";
  basisBps: number;
}

export interface CalibrationHint {
  severity: "OK" | "TUNE" | "ACTION";
  code:
    | "WELL_CALIBRATED"
    | "WIDEN_SLIPPAGE_BUFFER"
    | "ENABLE_AUTO_TWAP"
    | "QTY_PARTIAL_FILL"
    | "STATUS_DIVERGENCE";
  message: string;
  recommendation: string;
}

export interface ShadowComparisonResult {
  ticker: string;
  side: "buy" | "sell";
  pineBarClosePx: number;
  simulatedClmmFillPx: number;
  actualJupiterFillPx: number;
  simVsSignalBps: number;
  jupVsSignalBps: number;
  avgPriceDiffBps: number;
  executedQtyDiffPct: number;
  statusMatch: boolean;
  basisBps: number;
  hints: CalibrationHint[];
  computedAtIso: string;
}

export interface StrategyPassportRecord {
  id: string;
  name: string;
  ticker: string;
  pairLabel: string;
  poolAddress: string;
  timeframe: "5m" | "15m" | "1h" | "1d";
  scriptSha256: string;
  candleWindowHash: string;
  thresholdsFingerprint: string;
  gateStatus: "PASS" | "FAIL";
  gatePass: GatePass | null;
  criteria: GateCriterionResult[];
  holdoutSummary: {
    barCount: number;
    closedTrades: number;
    netProfitUsd: number;
    winRatePct: number;
    maxDrawdownPct: number;
    avgSlippageDragBps: number;
    weekendLossSharePct: number;
  };
  latestShadow: ShadowComparisonResult;
  solscanMemoTxSignature: string | null;
  createdAtIso: string;
  seeded?: boolean;
}

export interface TradingViewAlertPayload {
  secret?: string;
  ticker: string;
  poolAddress?: string;
  action: "buy" | "sell";
  price: number;
  notionalUsd?: number;
  timeframe?: "5m" | "15m" | "1h" | "1d";
  strategyName?: string;
  scriptSha256?: string;
  passportId?: string;
  basisBpsOverride?: number;
  simulated?: boolean;
  timestampIso?: string;
}

export interface WebhookEvaluationResult {
  accepted: boolean;
  reason: string;
  simulated: boolean;
  ticker: string;
  poolAddress: string;
  action: "buy" | "sell";
  signalPriceUsd: number;
  notionalUsd: number;
  firewall: FirewallDecision;
  shadow: ShadowComparisonResult;
  memoJson: string | null;
  memoBytes: number;
  receivedAtIso: string;
}

export interface SolanaActionGetResponse {
  type: "action";
  icon: string;
  title: string;
  description: string;
  label: string;
  links: {
    actions: Array<{
      type: "transaction";
      label: string;
      href: string;
      parameters?: Array<{
        name: string;
        label: string;
        required?: boolean;
      }>;
    }>;
  };
}
