import { NextResponse } from "next/server";
import {
  ALLOWLISTED_XSTOCKS_MINTS,
  MarketDataClient,
  USDC_MINT,
  createCompactMemoReceipt,
  evaluateRiskFirewall,
  fetchClmmDepthLadder,
  findVerifiedPool,
  serializeMemoReceipt,
  type GatePass,
} from "@temper/core";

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
  let body: FirewallCheckBody;
  try {
    body = (await request.json()) as FirewallCheckBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  if (!body || typeof body.source !== "string" || !body.source.trim() || typeof body.poolAddress !== "string" || !body.poolAddress.trim()) {
    return NextResponse.json(
      { error: "Both source and poolAddress are required." },
      { status: 400 }
    );
  }

  const pool = findVerifiedPool(body.poolAddress);
  const md = new MarketDataClient();
  const basis = await md.getBasisSnapshot(body.poolAddress);
  const ladder = await fetchClmmDepthLadder(body.poolAddress, {
    spotPriceUsd: basis.solanaPoolPriceUsd,
  });

  const notionalUsd = Math.max(1, Number(body.notionalUsd ?? 250) || 250);
  const basisBps =
    typeof body.basisBpsOverride === "number" ? body.basisBpsOverride : basis.basisBps;
  const dailyRealizedLossUsd =
    typeof body.dailyLossOverride === "number" ? body.dailyLossOverride : 0;

  const outputMint =
    (pool ? ALLOWLISTED_XSTOCKS_MINTS[pool.ticker] : undefined) ??
    ALLOWLISTED_XSTOCKS_MINTS.NVDAx!;

  const thresholdsFingerprint = body.thresholdsFingerprint ?? "";
  const gatePass = body.gatePass ?? null;

  const decision = evaluateRiskFirewall(
    {
      strategyId: "terminal-preview",
      poolAddress: body.poolAddress,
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
      poolLiquidityUsd: typeof body.poolLiquidityOverride === "number" ? body.poolLiquidityOverride : (pool?.snapshotLiquidityUsd ?? 0),
      basisBps,
      estimatedSlippageBps: ladder.points[1]?.priceImpactBps ?? 5,
      dailyRealizedLossUsd,
    },
    ladder
  );

  let memoJson: string | null = null;
  if (decision.allowed && gatePass) {
    const receipt = createCompactMemoReceipt({
      pool: body.poolAddress,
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
    memoJson,
    memoBytes: memoJson ? Buffer.byteLength(memoJson, "utf8") : 0,
  });
}
