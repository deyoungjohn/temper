import { NextResponse } from "next/server";
import { CoinGeckoClient } from "@temper/core";

export async function GET() {
  const cg = new CoinGeckoClient();
  const budget = await cg.getCreditBudget();

  return NextResponse.json({
    attribution: "Data by CoinGecko API",
    hasLiveApiKey: cg.hasLiveApiKey,
    budget,
  });
}
