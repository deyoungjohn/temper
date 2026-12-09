import { NextResponse } from "next/server";
import { MarketDataClient, type OhlcvTimeframe } from "@temper/core";

const ALLOWED_TIMEFRAMES = new Set<OhlcvTimeframe>(["15m", "1h", "1d"]);

export async function GET(
  request: Request,
  context: { params: Promise<{ address: string }> }
) {
  const { address } = await context.params;
  const { searchParams } = new URL(request.url);
  const rawTf = (searchParams.get("timeframe") ?? "1h") as OhlcvTimeframe;
  const timeframe: OhlcvTimeframe = ALLOWED_TIMEFRAMES.has(rawTf) ? rawTf : "1h";

  const cg = new MarketDataClient();
  const bars = await cg.getPoolOhlcv(address, timeframe);

  return NextResponse.json({
    attribution: "Solana Onchain Telemetry",
    poolAddress: address,
    timeframe,
    count: bars.length,
    bars,
  });
}
