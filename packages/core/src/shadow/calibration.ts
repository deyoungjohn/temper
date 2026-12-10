import type {
  CalibrationHint,
  ShadowComparisonInput,
  ShadowComparisonResult,
  TradingViewAlertPayload,
} from "./types.js";

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function signedSlippageBps(referencePx: number, fillPx: number, side: "buy" | "sell"): number {
  if (!Number.isFinite(referencePx) || referencePx <= 0) return 0;
  // Positive bps = worse fill (higher price on buy, lower price on sell)
  const raw = ((fillPx - referencePx) / referencePx) * 10_000;
  return round2(side === "buy" ? raw : -raw);
}

/**
 * Parallel Shadow Mode 3-Way Reality Check:
 * Compares Pine Bar-Close Price vs. Simulated CLMM Fill vs. Actual Jupiter Fill.
 */
export function computeShadowRealityCheck(
  input: ShadowComparisonInput
): ShadowComparisonResult {
  const simVsSignalBps = signedSlippageBps(
    input.pineBarClosePx,
    input.simulatedClmmFillPx,
    input.side
  );
  const jupVsSignalBps = signedSlippageBps(
    input.pineBarClosePx,
    input.actualJupiterFillPx,
    input.side
  );
  // Positive avgPriceDiffBps means actual Jupiter fill had more drag than the CLMM simulator predicted
  const avgPriceDiffBps = round2(jupVsSignalBps - simVsSignalBps);
  const absDiff = Math.abs(avgPriceDiffBps);

  const executedQtyDiffPct =
    input.requestedQty > 0
      ? round2(((input.executedQty - input.requestedQty) / input.requestedQty) * 100)
      : 0;
  const statusMatch = input.simulatedStatus === input.actualStatus;

  const hints: CalibrationHint[] = [];

  if (!statusMatch) {
    hints.push({
      severity: "ACTION",
      code: "STATUS_DIVERGENCE",
      message: `Simulator reported ${input.simulatedStatus} while live execution reported ${input.actualStatus}.`,
      recommendation:
        "Inspect live Risk Firewall basis/liquidity overrides before increasing Auto-mode notional.",
    });
  }

  if (Math.abs(executedQtyDiffPct) >= 5) {
    hints.push({
      severity: "TUNE",
      code: "QTY_PARTIAL_FILL",
      message: `Executed quantity differed from requested size by ${executedQtyDiffPct.toFixed(2)}%.`,
      recommendation:
        "Lower per-slice order size or enable Auto-TWAP slicing to reduce partial fill drift.",
    });
  }

  if (avgPriceDiffBps > 30) {
    hints.push({
      severity: "ACTION",
      code: "ENABLE_AUTO_TWAP",
      message: `Live Jupiter fill experienced +${avgPriceDiffBps.toFixed(2)} bps more drag than the CLMM paper model.`,
      recommendation:
        "Enable Auto-TWAP slicing (>30 bps divergence) and restrict execution to core US market hours.",
    });
  } else if (absDiff > 12) {
    hints.push({
      severity: "TUNE",
      code: "WIDEN_SLIPPAGE_BUFFER",
      message: `Actual vs. simulated fill diverged by ${avgPriceDiffBps >= 0 ? "+" : ""}${avgPriceDiffBps.toFixed(2)} bps.`,
      recommendation:
        "Adjust regime slippage multiplier by +15% in backtest assumptions for conservative holdout gating.",
    });
  }

  if (hints.length === 0) {
    hints.push({
      severity: "OK",
      code: "WELL_CALIBRATED",
      message: `3-Way Reality Check aligned within ${absDiff.toFixed(2)} bps (sim ${simVsSignalBps} bps vs. live ${jupVsSignalBps} bps).`,
      recommendation:
        "Paper CLMM slippage model closely tracks live Jupiter routing; no recalibration required.",
    });
  }

  return {
    ticker: input.ticker,
    side: input.side,
    pineBarClosePx: round2(input.pineBarClosePx),
    simulatedClmmFillPx: round2(input.simulatedClmmFillPx),
    actualJupiterFillPx: round2(input.actualJupiterFillPx),
    simVsSignalBps,
    jupVsSignalBps,
    avgPriceDiffBps,
    executedQtyDiffPct,
    statusMatch,
    basisBps: round2(input.basisBps),
    hints,
    computedAtIso: new Date().toISOString(),
  };
}

export function buildTradingViewAlertTemplate(params: {
  ticker: string;
  poolAddress: string;
  timeframe: "15m" | "1h" | "1d";
  strategyName: string;
  scriptSha256: string;
  passportId?: string;
  notionalUsd?: number;
  includeSecretPlaceholder?: boolean;
}): string {
  const payload: Record<string, unknown> = {
    ticker: params.ticker,
    poolAddress: params.poolAddress,
    action: "{{strategy.order.action}}",
    price: "{{close}}",
    notionalUsd: params.notionalUsd ?? 250,
    timeframe: params.timeframe,
    strategyName: params.strategyName,
    scriptSha256: params.scriptSha256,
    timestampIso: "{{timenow}}",
  };
  if (params.passportId) {
    payload.passportId = params.passportId;
  }
  if (params.includeSecretPlaceholder) {
    payload.secret = "YOUR_TEMPER_WEBHOOK_SECRET";
  }
  return JSON.stringify(payload, null, 2);
}

export function validateTradingViewPayload(
  raw: unknown,
  expectedSecret?: string
): { ok: true; payload: TradingViewAlertPayload } | { ok: false; error: string } {
  if (!raw || typeof raw !== "object") {
    return { ok: false, error: "Webhook body must be a JSON object." };
  }
  const obj = raw as Record<string, unknown>;
  const simulated = Boolean(obj.simulated);

  // Enforce shared secret only on non-simulated external webhook requests when configured
  if (expectedSecret && expectedSecret.trim().length > 0 && !simulated) {
    if (typeof obj.secret !== "string" || obj.secret !== expectedSecret.trim()) {
      return { ok: false, error: "Invalid or missing webhook secret." };
    }
  }

  const ticker = typeof obj.ticker === "string" ? obj.ticker.trim() : "";
  if (!ticker) {
    return { ok: false, error: "Missing required field: ticker." };
  }

  const rawAction =
    typeof obj.action === "string" ? obj.action.trim().toLowerCase() : "";
  if (rawAction !== "buy" && rawAction !== "sell") {
    return { ok: false, error: 'Field "action" must be "buy" or "sell".' };
  }

  const price = Number(obj.price);
  if (!Number.isFinite(price) || price <= 0) {
    return { ok: false, error: 'Field "price" must be a positive number.' };
  }

  const notionalUsd =
    obj.notionalUsd !== undefined ? Number(obj.notionalUsd) : 250;
  if (!Number.isFinite(notionalUsd) || notionalUsd <= 0) {
    return { ok: false, error: 'Field "notionalUsd" must be a positive number.' };
  }

  const tf =
    obj.timeframe === "15m" || obj.timeframe === "1h" || obj.timeframe === "1d"
      ? obj.timeframe
      : "15m";

  return {
    ok: true,
    payload: {
      secret: typeof obj.secret === "string" ? obj.secret : undefined,
      ticker,
      poolAddress:
        typeof obj.poolAddress === "string" && obj.poolAddress.trim().length > 0
          ? obj.poolAddress.trim()
          : undefined,
      action: rawAction,
      price,
      notionalUsd,
      timeframe: tf,
      strategyName:
        typeof obj.strategyName === "string"
          ? obj.strategyName.trim()
          : undefined,
      scriptSha256:
        typeof obj.scriptSha256 === "string"
          ? obj.scriptSha256.trim()
          : undefined,
      passportId:
        typeof obj.passportId === "string" ? obj.passportId.trim() : undefined,
      basisBpsOverride:
        obj.basisBpsOverride !== undefined && Number.isFinite(Number(obj.basisBpsOverride))
          ? Number(obj.basisBpsOverride)
          : undefined,
      simulated,
      timestampIso:
        typeof obj.timestampIso === "string"
          ? obj.timestampIso
          : new Date().toISOString(),
    },
  };
}
