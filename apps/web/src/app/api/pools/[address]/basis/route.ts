import { NextResponse } from "next/server";
import { MarketDataClient } from "@temper/core";
import { checkRateLimit, rateLimitExceededResponse } from "@/lib/rate-limit";
import { isValidSolanaAddress } from "@/lib/validation";

export async function GET(
  request: Request,
  context: { params: Promise<{ address: string }> }
) {
  const rl = checkRateLimit(request, "pools:basis", 60, 60_000);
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

  const cg = new MarketDataClient();
  const basis = await cg.getBasisSnapshot(address);

  return NextResponse.json({
    attribution: "Solana Onchain Telemetry",
    ...basis,
  });
}
