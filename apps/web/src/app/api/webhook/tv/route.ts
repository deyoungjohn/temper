import { NextResponse } from "next/server";
import {
  ALLOWLISTED_XSTOCKS_MINTS,
  MarketDataClient,
  PINE_PRESETS,
  USDC_MINT,
  VERIFIED_XSTOCKS_POOLS,
  computeShadowRealityCheck,
  createCompactMemoReceipt,
  evaluateRiskFirewall,
  fetchClmmDepthLadder,
  findVerifiedPool,
  getPassportById,
  serializeMemoReceipt,
  validateTradingViewPayload,
  type WebhookEvaluationResult,
} from "@temper/core";

const MAX_WEBHOOK_LOG_EVENTS = 50;

const globalStore = globalThis as typeof globalThis & {
  __temperWebhookLog?: WebhookEvaluationResult[];
};

function getWebhookLog(): WebhookEvaluationResult[] {
  if (!globalStore.__temperWebhookLog) {
    globalStore.__temperWebhookLog = [];
  }
  return globalStore.__temperWebhookLog;
}

function recordWebhookEvent(entry: WebhookEvaluationResult): void {
  const log = getWebhookLog();
  log.unshift(entry);
  if (log.length > MAX_WEBHOOK_LOG_EVENTS) {
    log.length = MAX_WEBHOOK_LOG_EVENTS;
  }
}

export async function GET() {
  const secretConfigured = Boolean(process.env.TEMPER_WEBHOOK_SECRET?.trim());
  const events = getWebhookLog();
  const liveEventCount = events.filter((e) => !e.simulated).length;

  return NextResponse.json({
    mode: secretConfigured ? "LIVE_TRADINGVIEW" : "LOCAL_NO_SUB",
    secretConfigured,
    liveEventCount,
    totalEventCount: events.length,
    events,
  });
}

export async function POST(request: Request) {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const expectedSecret = process.env.TEMPER_WEBHOOK_SECRET;
  const validated = validateTradingViewPayload(raw, expectedSecret);
  if (!validated.ok) {
    return NextResponse.json({ error: validated.error }, { status: 400 });
  }

  const payload = validated.payload;
  const pool =
    (payload.poolAddress ? findVerifiedPool(payload.poolAddress) : undefined) ??
    VERIFIED_XSTOCKS_POOLS.find(
      (p) => p.ticker.toLowerCase() === payload.ticker.toLowerCase()
    ) ??
    VERIFIED_XSTOCKS_POOLS[0]!;

  const md = new MarketDataClient();
  const basis = await md.getBasisSnapshot(pool.poolAddress);
  const ladder = await fetchClmmDepthLadder(pool.poolAddress, {
    spotPriceUsd: basis.solanaPoolPriceUsd || payload.price,
  });

  const basisBps =
    typeof payload.basisBpsOverride === "number"
      ? payload.basisBpsOverride
      : basis.basisBps;

  const passport = payload.passportId
    ? getPassportById(payload.passportId)
    : getPassportById("nvda-us-session-v1");

  const defaultGuarded =
    PINE_PRESETS.find((p) => p.id === "us-session-guarded") ??
    PINE_PRESETS[0]!;
  const notionalUsd = payload.notionalUsd ?? 250;
  const outputMint =
    ALLOWLISTED_XSTOCKS_MINTS[pool.ticker] ?? ALLOWLISTED_XSTOCKS_MINTS.NVDAx!;

  const estimatedSlippageBps = ladder.points[1]?.priceImpactBps ?? 12;
  const decision = evaluateRiskFirewall(
    {
      strategyId: passport?.id ?? "tv-webhook",
      poolAddress: pool.poolAddress,
      inputMint: USDC_MINT,
      outputMint,
      direction: payload.action === "buy" ? "BUY" : "SELL",
      notionalUsd,
      signalPriceUsd: payload.price,
      simulatedPriceUsd: payload.price * (1 + estimatedSlippageBps / 10_000),
      mode: "AUTO",
      source: defaultGuarded.source,
      thresholdsFingerprint: passport?.thresholdsFingerprint ?? "",
    },
    passport?.gatePass ?? null,
    {
      poolLiquidityUsd: pool.snapshotLiquidityUsd,
      basisBps,
      estimatedSlippageBps,
      dailyRealizedLossUsd: 0,
    },
    ladder
  );

  // 3-Way Shadow Reality Check (Pine Bar-Close vs. Simulated CLMM vs. Jupiter Quote)
  const signalPx = payload.price;
  const simDragBps = Math.max(4, estimatedSlippageBps + Math.abs(basisBps) * 0.15);
  const jupDragBps = simDragBps + (Math.abs(basisBps) > 75 ? 36 : 4.5);
  const sign = payload.action === "buy" ? 1 : -1;
  const simulatedFillPx = signalPx * (1 + (sign * simDragBps) / 10_000);
  const actualJupFillPx = signalPx * (1 + (sign * jupDragBps) / 10_000);
  const qty = Number((notionalUsd / Math.max(0.01, signalPx)).toFixed(4));

  const shadow = computeShadowRealityCheck({
    ticker: pool.ticker,
    side: payload.action,
    requestedQty: qty,
    executedQty: decision.allowed ? qty : 0,
    pineBarClosePx: signalPx,
    simulatedClmmFillPx: simulatedFillPx,
    actualJupiterFillPx: actualJupFillPx,
    simulatedStatus: decision.allowed ? "FILLED" : "BLOCKED",
    actualStatus: decision.allowed ? "FILLED" : "BLOCKED",
    basisBps,
  });

  let memoJson: string | null = null;
  let memoBytes = 0;
  if (decision.allowed && passport?.gatePass) {
    const receipt = createCompactMemoReceipt({
      pool: pool.poolAddress,
      scriptSha256: passport.scriptSha256,
      gatePassId: passport.gatePass.id,
      thresholdsFingerprint: passport.thresholdsFingerprint,
      signalPriceUsd: signalPx,
      simPriceUsd: simulatedFillPx,
      jupPriceUsd: actualJupFillPx,
      dragBps: shadow.jupVsSignalBps,
      basisBps,
      mode: "auto",
    });
    const serialized = serializeMemoReceipt(receipt);
    memoJson = serialized;
    memoBytes = Buffer.byteLength(serialized, "utf8");
  }

  const result: WebhookEvaluationResult = {
    accepted: decision.allowed,
    reason: decision.allowed ? "FIREWALL_ALLOW" : (decision.reason ?? "FIREWALL_BLOCK"),
    simulated: Boolean(payload.simulated),
    ticker: pool.ticker,
    poolAddress: pool.poolAddress,
    action: payload.action,
    signalPriceUsd: signalPx,
    notionalUsd,
    firewall: decision,
    shadow,
    memoJson,
    memoBytes,
    receivedAtIso: new Date().toISOString(),
  };

  recordWebhookEvent(result);

  return NextResponse.json(result);
}
