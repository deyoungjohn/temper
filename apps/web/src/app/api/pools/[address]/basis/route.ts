import { NextResponse } from "next/server";
import { MarketDataClient } from "@temper/core";

export async function GET(
  _request: Request,
  context: { params: Promise<{ address: string }> }
) {
  const { address } = await context.params;
  const cg = new MarketDataClient();
  const basis = await cg.getBasisSnapshot(address);

  return NextResponse.json({
    attribution: "Solana Onchain Telemetry",
    ...basis,
  });
}
