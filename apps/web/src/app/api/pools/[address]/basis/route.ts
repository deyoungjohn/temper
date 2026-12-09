import { NextResponse } from "next/server";
import { CoinGeckoClient } from "@temper/core";

export async function GET(
  _request: Request,
  context: { params: Promise<{ address: string }> }
) {
  const { address } = await context.params;
  const cg = new CoinGeckoClient();
  const basis = await cg.getBasisSnapshot(address);

  return NextResponse.json({
    attribution: "Data by CoinGecko API",
    ...basis,
  });
}
