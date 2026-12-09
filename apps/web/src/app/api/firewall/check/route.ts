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
  source: string;
  poolAddress: string;
  thresholdsFingerprint: string;
  gatePass: GatePass | null;
  notionalUsd?: number;
  basisBpsOverride?: number;
  dailyLossOverride?: number;
}

export async function POST(request: Request) {
  const body = (await request.json()) as FirewallCheckBody;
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
      thresholdsFingerprint: body.thresholdsFingerprint,
    },
    body.gatePass,
    {
      poolLiquidityUsd: pool?.snapshotLiquidityUsd ?? 0,
      basisBps,
      estimatedSlippageBps: ladder.points[1]?.priceImpactBps ?? 5,
      dailyRealizedLossUsd,
    },
    ladder
  );

  let memoJson: string | null = null;
  if (decision.allowed && body.gatePass) {
    const receipt = createCompactMemoReceipt({
      pool: body.poolAddress,
      scriptSha256: body.gatePass.scriptSha256,
      gatePassId: body.gatePass.id,
      thresholdsFingerprint: body.thresholdsFingerprint,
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
