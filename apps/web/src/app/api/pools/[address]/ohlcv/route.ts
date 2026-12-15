import { NextResponse } from "next/server";
import { MarketDataClient, type OhlcvTimeframe } from "@temper/core";
import { checkRateLimit, rateLimitExceededResponse } from "@/lib/rate-limit";
import { isValidSolanaAddress } from "@/lib/validation";

const ALLOWED_TIMEFRAMES = new Set<OhlcvTimeframe>(["5m", "15m", "1h", "1d"]);

export async function GET(
  request: Request,
  context: { params: Promise<{ address: string }> }
) {
  const rl = checkRateLimit(request, "pools:ohlcv", 60, 60_000);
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
  const rawTf = (searchParams.get("timeframe") ?? "1h") as OhlcvTimeframe;
  const timeframe: OhlcvTimeframe = ALLOWED_TIMEFRAMES.has(rawTf) ? rawTf : "1h";

  const cg = new MarketDataClient();
  const bars = await cg.getPoolOhlcv(address, timeframe);

  return NextResponse.json({
    attribution: "Powered by CoinGecko API",
    poolAddress: address,
    timeframe,
    count: bars.length,
    bars,
  });
}
