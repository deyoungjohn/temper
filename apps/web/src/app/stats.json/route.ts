import { NextResponse } from "next/server";
import { getTemperOnchainProof } from "@/lib/onchain-proof";
import { checkRateLimit, rateLimitExceededResponse } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const rl = checkRateLimit(request, "stats:json", 60, 60_000);
  if (!rl.allowed) {
    return rateLimitExceededResponse(rl.retryAfterSec);
  }

  try {
    const proof = await getTemperOnchainProof();
    return NextResponse.json(proof, {
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Cache-Control": "public, s-maxage=30, stale-while-revalidate=60",
      },
    });
  } catch {
    return NextResponse.json(
      { error: "Unable to load live Solana Mainnet telemetry right now." },
      { status: 503 }
    );
  }
}
