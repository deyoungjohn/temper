import { NextResponse } from "next/server";
import { getTemperOnchainProof } from "@/lib/onchain-proof";

export const dynamic = "force-dynamic";

export async function GET() {
  const proof = await getTemperOnchainProof();
  return NextResponse.json(proof, {
    headers: {
      "Access-Control-Allow-Origin": "*",
      "Cache-Control": "public, s-maxage=30, stale-while-revalidate=60",
    },
  });
}
