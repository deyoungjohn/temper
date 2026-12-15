import { NextResponse } from "next/server";
import {
  getPassportById,
  recordPassportAnchorSignature,
  verifyPassportAnchorOnChain,
} from "@temper/core";
import { checkRateLimit, rateLimitExceededResponse } from "@/lib/rate-limit";
import { isValidSolanaSignature } from "@/lib/validation";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const rl = checkRateLimit(request, "passports:anchor", 10, 60_000);
  if (!rl.allowed) {
    return rateLimitExceededResponse(rl.retryAfterSec);
  }

  const { id } = await context.params;
  if (!id || id.length > 128 || !/^[a-zA-Z0-9_-]+$/.test(id)) {
    return NextResponse.json({ error: "Invalid passport identifier." }, { status: 400 });
  }
  let body: { signature?: string };
  try {
    body = (await request.json()) as { signature?: string };
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const signature = typeof body.signature === "string" ? body.signature.trim() : "";
  if (!signature || !isValidSolanaSignature(signature)) {
    return NextResponse.json(
      { error: "A valid Base58 Solana transaction signature is required." },
      { status: 400 }
    );
  }

  const passport = getPassportById(id);
  if (!passport) {
    return NextResponse.json({ error: `Passport "${id}" not found.` }, { status: 404 });
  }

  // Enforce immutability once anchored on-chain
  if (passport.solscanMemoTxSignature) {
    return NextResponse.json(
      {
        error: "Passport is already anchored on-chain and cannot be overwritten.",
        existingSignature: passport.solscanMemoTxSignature,
        solscanUrl: `https://solscan.io/tx/${passport.solscanMemoTxSignature}`,
      },
      { status: 409 }
    );
  }

  // Verify the transaction on-chain via Solana RPC and match SPL Memo v2 receipt fields
  const verification = await verifyPassportAnchorOnChain({
    signature,
    expectedScriptSha256: passport.scriptSha256,
    expectedPoolAddress: passport.poolAddress,
  });

  if (!verification.verified) {
    return NextResponse.json(
      { error: verification.reason ?? "On-chain memo verification failed." },
      { status: 422 }
    );
  }

  try {
    const updated = recordPassportAnchorSignature(id, signature);
    if (!updated) {
      return NextResponse.json({ error: `Passport "${id}" not found.` }, { status: 404 });
    }
    return NextResponse.json({
      passport: updated,
      solscanUrl: `https://solscan.io/tx/${updated.solscanMemoTxSignature}`,
    });
  } catch {
    return NextResponse.json(
      { error: "Failed to record anchor signature." },
      { status: 409 }
    );
  }
}
