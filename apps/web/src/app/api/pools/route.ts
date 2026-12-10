import { NextResponse } from "next/server";
import { MarketDataClient, VERIFIED_XSTOCKS_POOLS } from "@temper/core";
import { checkRateLimit, rateLimitExceededResponse } from "@/lib/rate-limit";
import { MAX_POOL_SEARCH_QUERY_LEN } from "@/lib/validation";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const query = searchParams.get("query")?.trim();

  if (query) {
    const rl = checkRateLimit(request, "pools:search", 30, 60_000);
    if (!rl.allowed) {
      return rateLimitExceededResponse(rl.retryAfterSec);
    }
    if (query.length > MAX_POOL_SEARCH_QUERY_LEN) {
      return NextResponse.json(
        { error: `Query exceeds maximum length of ${MAX_POOL_SEARCH_QUERY_LEN} characters.` },
        { status: 400 }
      );
    }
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
