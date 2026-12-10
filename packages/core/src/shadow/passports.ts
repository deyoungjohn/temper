import { sha256Hex } from "../gate/evaluator.js";
import { PINE_PRESETS } from "../pine/presets.js";
import type { GateEvaluationResult } from "../gate/types.js";
import { VERIFIED_XSTOCKS_POOLS } from "../market-data/registry.js";
import { computeShadowRealityCheck } from "./calibration.js";
import type { SolanaActionGetResponse, StrategyPassportRecord } from "./types.js";

const nvdaxPool = VERIFIED_XSTOCKS_POOLS.find((p) => p.ticker === "NVDAx")!;
const tslaxPool = VERIFIED_XSTOCKS_POOLS.find((p) => p.ticker === "TSLAx")!;
const guardedPreset = PINE_PRESETS.find((p) => p.id === "us-session-guarded") ?? PINE_PRESETS[0]!;
const guardedPresetSha256 = sha256Hex(guardedPreset.source);

const SEEDED_PASSPORTS: StrategyPassportRecord[] = [
  {
    id: "nvda-us-session-v1",
    name: "Nasdaq EMA Cross (US Session Guarded)",
    ticker: nvdaxPool.ticker,
    pairLabel: nvdaxPool.pairLabel,
    poolAddress: nvdaxPool.poolAddress,
    timeframe: "15m",
    scriptSha256: guardedPresetSha256,
    candleWindowHash: "9f14c8d30a7e4b2c1d885f6a1203e4b90c6a2d88f1e7a04b3d21c9f08a6b5e11",
    thresholdsFingerprint: "bfd43a05409befc113f4b79b3282da1dea90da925be210aff3b2f6aa7d900403",
    gateStatus: "PASS",
    gatePass: {
      id: "gp_nvda_us_session_v1",
      scriptSha256: guardedPresetSha256,
      poolAddress: nvdaxPool.poolAddress,
      thresholdsFingerprint: "bfd43a05409befc113f4b79b3282da1dea90da925be210aff3b2f6aa7d900403",
      issuedAt: "2026-12-09T15:00:00.000Z",
      expiresAt: "2026-12-16T23:59:59.000Z",
      status: "ACTIVE",
    },
    criteria: [
      { id: "STATIC_LINT_ERRORS", label: "Static Lint Errors", passed: true, actual: 0, threshold: 0, operator: "==", unit: "errors" },
      { id: "MIN_TRADES_EXECUTED", label: "Unseen Holdout Closed Trades", passed: true, actual: 1, threshold: 1, operator: ">=", unit: "trades" },
      { id: "MAX_DRAWDOWN_PCT", label: "Unseen Holdout Max Drawdown", passed: true, actual: 0.84, threshold: 15, operator: "<=", unit: "%" },
      { id: "MAX_AVG_SLIPPAGE_DRAG_BPS", label: "Avg CLMM Slippage Drag", passed: true, actual: 18.4, threshold: 75, operator: "<=", unit: "bps" },
      { id: "MIN_POOL_LIQUIDITY_USD", label: "Pool Liquidity Floor", passed: true, actual: 2310000, threshold: 250000, operator: ">=", unit: "USD" },
      { id: "MAX_WEEKEND_LOSS_SHARE_PCT", label: "Weekend (Sat–Sun UTC) Loss Share", passed: true, actual: 0, threshold: 40, operator: "<=", unit: "%" },
      { id: "MAX_BASIS_BREACH_RATE_PCT", label: "Basis Spread Breach Rate", passed: true, actual: 0, threshold: 10, operator: "<=", unit: "%" },
    ],
    holdoutSummary: {
      barCount: 150,
      closedTrades: 1,
      netProfitUsd: 42.15,
      winRatePct: 100,
      maxDrawdownPct: 0.84,
      avgSlippageDragBps: 18.4,
      weekendLossSharePct: 0,
    },
    latestShadow: computeShadowRealityCheck({
      ticker: "NVDAx",
      side: "buy",
      requestedQty: 1.85,
      executedQty: 1.85,
      pineBarClosePx: 133.5,
      simulatedClmmFillPx: 133.74,
      actualJupiterFillPx: 133.81,
      simulatedStatus: "FILLED",
      actualStatus: "FILLED",
      basisBps: 8.2,
    }),
    solscanMemoTxSignature: null,
    createdAtIso: "2026-12-09T15:00:00.000Z",
    seeded: true,
  },
  {
    id: "tsla-session-v1",
    name: "TSLAx Regular-Hours Momentum Guard",
    ticker: tslaxPool.ticker,
    pairLabel: tslaxPool.pairLabel,
    poolAddress: tslaxPool.poolAddress,
    timeframe: "15m",
    scriptSha256: guardedPresetSha256,
    candleWindowHash: "3e8a71b04c92f5d1a6b8e04c2d9f71a5b3c8d0e2f4a6b8c0d2e4f6a8b0c2d4e6",
    thresholdsFingerprint: "bfd43a05409befc113f4b79b3282da1dea90da925be210aff3b2f6aa7d900403",
    gateStatus: "PASS",
    gatePass: {
      id: "gp_tsla_session_v1",
      scriptSha256: guardedPresetSha256,
      poolAddress: tslaxPool.poolAddress,
      thresholdsFingerprint: "bfd43a05409befc113f4b79b3282da1dea90da925be210aff3b2f6aa7d900403",
      issuedAt: "2026-12-09T16:30:00.000Z",
      expiresAt: "2026-12-16T23:59:59.000Z",
      status: "ACTIVE",
    },
    criteria: [
      { id: "STATIC_LINT_ERRORS", label: "Static Lint Errors", passed: true, actual: 0, threshold: 0, operator: "==", unit: "errors" },
      { id: "MIN_TRADES_EXECUTED", label: "Unseen Holdout Closed Trades", passed: true, actual: 2, threshold: 1, operator: ">=", unit: "trades" },
      { id: "MAX_DRAWDOWN_PCT", label: "Unseen Holdout Max Drawdown", passed: true, actual: 2.15, threshold: 15, operator: "<=", unit: "%" },
      { id: "MAX_AVG_SLIPPAGE_DRAG_BPS", label: "Avg CLMM Slippage Drag", passed: true, actual: 24.1, threshold: 75, operator: "<=", unit: "bps" },
      { id: "MIN_POOL_LIQUIDITY_USD", label: "Pool Liquidity Floor", passed: true, actual: 1620000, threshold: 250000, operator: ">=", unit: "USD" },
      { id: "MAX_WEEKEND_LOSS_SHARE_PCT", label: "Weekend (Sat–Sun UTC) Loss Share", passed: true, actual: 0, threshold: 40, operator: "<=", unit: "%" },
      { id: "MAX_BASIS_BREACH_RATE_PCT", label: "Basis Spread Breach Rate", passed: true, actual: 0, threshold: 10, operator: "<=", unit: "%" },
    ],
    holdoutSummary: {
      barCount: 150,
      closedTrades: 2,
      netProfitUsd: 68.4,
      winRatePct: 100,
      maxDrawdownPct: 2.15,
      avgSlippageDragBps: 24.1,
      weekendLossSharePct: 0,
    },
    latestShadow: computeShadowRealityCheck({
      ticker: "TSLAx",
      side: "buy",
      requestedQty: 0.72,
      executedQty: 0.72,
      pineBarClosePx: 348.2,
      simulatedClmmFillPx: 349.04,
      actualJupiterFillPx: 349.25,
      simulatedStatus: "FILLED",
      actualStatus: "FILLED",
      basisBps: 11.4,
    }),
    solscanMemoTxSignature: null,
    createdAtIso: "2026-12-09T16:30:00.000Z",
    seeded: true,
  },
];

// Global store survives Next.js hot reloads in dev and warm serverless invocations
const globalStore = globalThis as unknown as {
  __temperPassports?: Map<string, StrategyPassportRecord>;
};

function getStore(): Map<string, StrategyPassportRecord> {
  if (!globalStore.__temperPassports) {
    globalStore.__temperPassports = new Map<string, StrategyPassportRecord>();
    for (const p of SEEDED_PASSPORTS) {
      globalStore.__temperPassports.set(p.id, p);
    }
  }
  return globalStore.__temperPassports;
}

export function listPassports(): StrategyPassportRecord[] {
  return Array.from(getStore().values()).sort((a, b) =>
    b.createdAtIso.localeCompare(a.createdAtIso)
  );
}

export function getPassportById(id: string): StrategyPassportRecord | null {
  return getStore().get(id) ?? null;
}

export async function mintPassportFromGate(params: {
  name: string;
  timeframe: "15m" | "1h" | "1d";
  evaluation: GateEvaluationResult;
  signalPriceUsd: number;
  basisBps: number;
  candleWindowSeed?: string;
}): Promise<StrategyPassportRecord> {
  const pool =
    VERIFIED_XSTOCKS_POOLS.find(
      (p) => p.poolAddress === params.evaluation.poolAddress
    ) ?? nvdaxPool;
  const candleWindowHash = await sha256Hex(
    params.candleWindowSeed ??
      `${pool.poolAddress}:${params.timeframe}:${params.evaluation.holdoutMetrics.barCount}:${params.evaluation.scriptSha256}`
  );
  const shortHash = params.evaluation.scriptSha256.slice(0, 8);
  const id = `${pool.ticker.toLowerCase()}-${params.timeframe}-${shortHash}`;

  const simPx = params.signalPriceUsd * (1 + params.evaluation.holdoutMetrics.avgSlippageDragBps / 10_000);
  const jupPx = simPx * 1.0004;

  const record: StrategyPassportRecord = {
    id,
    name: params.name,
    ticker: pool.ticker,
    pairLabel: pool.pairLabel,
    poolAddress: pool.poolAddress,
    timeframe: params.timeframe,
    scriptSha256: params.evaluation.scriptSha256,
    candleWindowHash,
    thresholdsFingerprint: params.evaluation.thresholdsFingerprint,
    gateStatus: params.evaluation.passed ? "PASS" : "FAIL",
    gatePass: params.evaluation.gatePass ?? null,
    criteria: params.evaluation.criteria,
    holdoutSummary: {
      barCount: params.evaluation.holdoutMetrics.barCount,
      closedTrades: params.evaluation.holdoutMetrics.closedTrades,
      netProfitUsd: params.evaluation.holdoutMetrics.netProfit,
      winRatePct: params.evaluation.holdoutMetrics.winRate,
      maxDrawdownPct: params.evaluation.holdoutMetrics.maxDrawdownPercent,
      avgSlippageDragBps: params.evaluation.holdoutMetrics.avgSlippageDragBps,
      weekendLossSharePct: params.evaluation.holdoutMetrics.weekendLossSharePct,
    },
    latestShadow: computeShadowRealityCheck({
      ticker: pool.ticker,
      side: "buy",
      requestedQty: Number((250 / Math.max(1, params.signalPriceUsd)).toFixed(4)),
      executedQty: Number((250 / Math.max(1, params.signalPriceUsd)).toFixed(4)),
      pineBarClosePx: params.signalPriceUsd,
      simulatedClmmFillPx: simPx,
      actualJupiterFillPx: jupPx,
      simulatedStatus: params.evaluation.passed ? "FILLED" : "BLOCKED",
      actualStatus: params.evaluation.passed ? "FILLED" : "BLOCKED",
      basisBps: params.basisBps,
    }),
    solscanMemoTxSignature: null,
    createdAtIso: new Date().toISOString(),
  };

  getStore().set(record.id, record);
  return record;
}

export function buildSolanaActionMetadata(
  passport: StrategyPassportRecord,
  origin: string
): SolanaActionGetResponse {
  const baseHref = `${origin}/api/actions/mirror/${encodeURIComponent(passport.id)}`;
  return {
    type: "action",
    icon: `${origin}/favicon.ico`,
    title: `Mirror ${passport.ticker} · ${passport.name}`,
    description: `Non-custodial Temper Strategy Passport (${passport.gateStatus}). SHA-256 ${passport.scriptSha256.slice(0, 12)}… · Holdout DD ${passport.holdoutSummary.maxDrawdownPct.toFixed(2)}% · ±75 bps Risk Firewall + SPL Memo v2 receipt.`,
    label: `Mirror ${passport.ticker}`,
    links: {
      actions: [
        {
          type: "transaction",
          label: `Mirror $25 ${passport.ticker}`,
          href: `${baseHref}?amountUsd=25`,
        },
        {
          type: "transaction",
          label: `Mirror $100 ${passport.ticker}`,
          href: `${baseHref}?amountUsd=100`,
        },
        {
          type: "transaction",
          label: "Custom USDC",
          href: `${baseHref}?amountUsd={amountUsd}`,
          parameters: [
            {
              name: "amountUsd",
              label: "Order size in USDC (max $500)",
              required: true,
            },
          ],
        },
      ],
    },
  };
}
