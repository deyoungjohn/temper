import { NextResponse } from "next/server";
import { MarketDataClient } from "@temper/core";

export async function GET() {
  const cg = new MarketDataClient();
  const budget = await cg.getCreditBudget();

  return NextResponse.json({
    attribution: "Solana Onchain Telemetry",
    hasLiveApiKey: cg.hasLiveApiKey,
    budget,
  });
}
