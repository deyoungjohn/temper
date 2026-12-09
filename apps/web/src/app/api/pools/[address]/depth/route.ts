import { NextResponse } from "next/server";
import {
  MarketDataClient,
  fetchClmmDepthLadder,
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
  const basis = await md.getBasisSnapshot(address);
  const ladder = await fetchClmmDepthLadder(address, {
    spotPriceUsd: basis.solanaPoolPriceUsd,
  });
  const twap = planAutoTwap(orderUsd, ladder, maxSlippageBps);

  return NextResponse.json({
    ladder,
    twap,
  });
}
