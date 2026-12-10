import { NextResponse } from "next/server";
import {
  ALLOWLISTED_XSTOCKS_MINTS,
  MarketDataClient,
  fetchClmmDepthLadder,
  findVerifiedPool,
  planAutoTwap,
} from "@temper/core";
import { checkRateLimit, rateLimitExceededResponse } from "@/lib/rate-limit";
import { isValidSolanaAddress } from "@/lib/validation";

export async function GET(
  request: Request,
  context: { params: Promise<{ address: string }> }
) {
  const rl = checkRateLimit(request, "pools:depth", 60, 60_000);
  if (!rl.allowed) {
    return rateLimitExceededResponse(rl.retryAfterSec);
  }

  const { address } = await context.params;
  if (!isValidSolanaAddress(address)) {
    return NextResponse.json(
      { error: "Invalid Solana pool address format." },
      { status: 400 }
    );
  }

  const { searchParams } = new URL(request.url);
  const orderUsd = Math.max(10, Math.min(1_000_000, Number(searchParams.get("orderUsd") ?? "25000") || 25000));
  const maxSlippageBps = Math.max(5, Math.min(500, Number(searchParams.get("maxSlippageBps") ?? "50") || 50));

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
