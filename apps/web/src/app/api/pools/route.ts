import { NextResponse } from "next/server";
import { MarketDataClient, VERIFIED_XSTOCKS_POOLS } from "@temper/core";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const query = searchParams.get("query")?.trim();

  if (query) {
    const cg = new MarketDataClient();
    const pools = await cg.searchSolanaPools(query);
    return NextResponse.json({
      attribution: "Solana Onchain Telemetry",
      query,
      pools,
    });
  }

  return NextResponse.json({
    attribution: "Solana Onchain Telemetry",
    pools: VERIFIED_XSTOCKS_POOLS,
  });
}
