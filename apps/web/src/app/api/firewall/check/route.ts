import { NextResponse } from "next/server";
import {
  ALLOWLISTED_ALL_MINTS,
  MarketDataClient,
  USDC_MINT,
  createCompactMemoReceipt,
  evaluateRiskFirewall,
  fetchClmmDepthLadder,
  findVerifiedPool,
  serializeMemoReceipt,
  type GatePass,
} from "@temper/core";
import { checkRateLimit, rateLimitExceededResponse } from "@/lib/rate-limit";
import { isValidSolanaAddress, MAX_PINE_SOURCE_BYTES } from "@/lib/validation";

interface FirewallCheckBody {
  source?: string;
  poolAddress?: string;
  thresholdsFingerprint?: string;
  gatePass?: GatePass | null;
  notionalUsd?: number;
  basisBpsOverride?: number;
  dailyLossOverride?: number;
  poolLiquidityOverride?: number;
}

export async function POST(request: Request) {
  const rl = checkRateLimit(request, "firewall:check", 30, 60_000);
  if (!rl.allowed) {
    return rateLimitExceededResponse(rl.retryAfterSec);
  }

  let body: FirewallCheckBody;
  try {
    body = (await request.json()) as FirewallCheckBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  if (
    !body ||
    typeof body.source !== "string" ||
    !body.source.trim() ||
    typeof body.poolAddress !== "string" ||
    !body.poolAddress.trim()
  ) {
    return NextResponse.json(
      { error: "Both source and poolAddress are required." },
      { status: 400 }
    );
  }

  if (Buffer.byteLength(body.source, "utf8") > MAX_PINE_SOURCE_BYTES) {
    return NextResponse.json(
      { error: `Pine script source exceeds ${MAX_PINE_SOURCE_BYTES} byte limit.` },
      { status: 413 }
    );
  }

  const poolAddress = body.poolAddress.trim();
  if (!isValidSolanaAddress(poolAddress)) {
    return NextResponse.json(
      { error: "Invalid Solana poolAddress format." },
      { status: 400 }
    );
  }

  const simulationMode =
    typeof body.basisBpsOverride === "number" ||
    typeof body.dailyLossOverride === "number" ||
    typeof body.poolLiquidityOverride === "number";

  const pool = findVerifiedPool(poolAddress);
  const md = new MarketDataClient();
  const [basis, meta] = await Promise.all([
    md.getBasisSnapshot(poolAddress),
    typeof body.poolLiquidityOverride === "number"
      ? Promise.resolve(null)
      : md.getPoolMetadata(poolAddress).catch(() => null),
  ]);
  const livePoolLiquidityUsd =
    typeof body.poolLiquidityOverride === "number"
      ? body.poolLiquidityOverride
      : meta?.reserveInUsd && meta.reserveInUsd > 0
        ? meta.reserveInUsd
        : (pool?.snapshotLiquidityUsd ?? 0);
  const ladder = await fetchClmmDepthLadder(poolAddress, {
    spotPriceUsd: basis.solanaPoolPriceUsd,
    poolLiquidityUsd: livePoolLiquidityUsd,
  });

  const notionalUsd = Math.max(1, Math.min(1_000_000, Number(body.notionalUsd ?? 250) || 250));
  const basisBps =
    typeof body.basisBpsOverride === "number" ? body.basisBpsOverride : basis.basisBps;
  const dailyRealizedLossUsd =
    typeof body.dailyLossOverride === "number" ? body.dailyLossOverride : 0;

  // Never silently fall back to NVDAx for unlisted/non-equity pools — let Risk Firewall block MINT_NOT_ALLOWLISTED.
  const outputMint = pool
    ? (ALLOWLISTED_ALL_MINTS[pool.ticker] ?? poolAddress)
    : poolAddress;

  const thresholdsFingerprint = body.thresholdsFingerprint ?? "";
  const gatePass = body.gatePass ?? null;

  const decision = evaluateRiskFirewall(
    {
      strategyId: "terminal-preview",
      poolAddress,
      inputMint: USDC_MINT,
      outputMint,
      direction: "BUY",
      notionalUsd,
      signalPriceUsd: basis.solanaPoolPriceUsd,
      simulatedPriceUsd: basis.solanaPoolPriceUsd,
      mode: "AUTO",
      source: body.source,
      thresholdsFingerprint,
    },
    gatePass,
    {
      poolLiquidityUsd: livePoolLiquidityUsd,
      basisBps,
      estimatedSlippageBps: ladder.points[1]?.priceImpactBps ?? 5,
      dailyRealizedLossUsd,
    },
    ladder
  );

  // Never emit an executable SPL Memo receipt when client-supplied simulation overrides were active.
  let memoJson: string | null = null;
  if (!simulationMode && decision.allowed && gatePass) {
    const receipt = createCompactMemoReceipt({
      pool: poolAddress,
      scriptSha256: gatePass.scriptSha256,
      gatePassId: gatePass.id,
      thresholdsFingerprint,
      signalPriceUsd: basis.solanaPoolPriceUsd,
      simPriceUsd: basis.solanaPoolPriceUsd,
      jupPriceUsd: Number(
        (
          basis.solanaPoolPriceUsd *
          (1 + (decision.twapPlan?.slicedImpactBps ?? 2) / 10_000)
        ).toFixed(4)
      ),
      dragBps: decision.twapPlan?.slicedImpactBps ?? 2,
      basisBps,
      mode: "auto",
    });
    memoJson = serializeMemoReceipt(receipt);
  }

  return NextResponse.json({
    decision,
    simulationMode,
    memoJson,
    memoBytes: memoJson ? Buffer.byteLength(memoJson, "utf8") : 0,
  });
}
