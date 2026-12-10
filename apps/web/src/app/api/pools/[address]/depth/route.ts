import { NextResponse } from "next/server";
import {
  ALLOWLISTED_XSTOCKS_MINTS,
  MarketDataClient,
  fetchClmmDepthLadder,
  findVerifiedPool,
  planAutoTwap,
} from "@temper/core";

export async function GET(
  request: Request,
  context: { params: Promise<{ address: string }> }
) {
  const { address } = await context.params;
  const { searchParams } = new URL(request.url);
  const orderUsd = Math.max(10, Number(searchParams.get("orderUsd") ?? "25000") || 25000);
  const maxSlippageBps = Math.max(5, Number(searchParams.get("maxSlippageBps") ?? "50") || 50);

  const md = new MarketDataClient();
  const [basis, meta] = await Promise.all([
    md.getBasisSnapshot(address),
    md.getPoolMetadata(address),
  ]);
  const pool = findVerifiedPool(address);
  const outputMint = pool ? ALLOWLISTED_XSTOCKS_MINTS[pool.ticker] : undefined;

  const ladder = await fetchClmmDepthLadder(address, {
    spotPriceUsd: basis.solanaPoolPriceUsd,
    poolLiquidityUsd: meta.reserveInUsd,
    outputMint,
    fetchFn: fetch,
  });
  const twap = planAutoTwap(orderUsd, ladder, maxSlippageBps);

  return NextResponse.json({
    ladder,
    twap,
  });
}
