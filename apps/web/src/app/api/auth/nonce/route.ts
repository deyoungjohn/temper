import { NextResponse } from "next/server";
import { z } from "zod";
import { issueWalletAuthNonce } from "@/lib/auth";
import { checkRateLimit, rateLimitExceededResponse } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

const nonceSchema = z.object({
  wallet: z.string().trim().regex(/^[1-9A-HJ-NP-Za-km-z]{32,44}$/),
});

export async function POST(req: Request) {
  const rl = checkRateLimit(req, "auth:nonce", 30, 60_000);
  if (!rl.allowed) return rateLimitExceededResponse(rl.retryAfterSec);

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = nonceSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid Solana wallet address." }, { status: 400 });
  }

  const { nonce, message } = issueWalletAuthNonce(parsed.data.wallet);
  return NextResponse.json({ nonce, message });
}
