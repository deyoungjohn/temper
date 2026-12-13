import { NextResponse } from "next/server";
import { z } from "zod";
import {
  SESSION_COOKIE_NAME,
  createSignedSessionCookie,
  verifyWalletAuthSignature,
} from "@/lib/auth";
import { checkRateLimit, rateLimitExceededResponse } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

const verifySchema = z.object({
  wallet: z.string().trim().regex(/^[1-9A-HJ-NP-Za-km-z]{32,44}$/),
  nonce: z.string().trim().regex(/^[a-f0-9]{32}$/i),
  signatureBase64: z.string().trim().min(64).max(128),
});

export async function POST(req: Request) {
  const rl = checkRateLimit(req, "auth:verify", 20, 60_000);
  if (!rl.allowed) return rateLimitExceededResponse(rl.retryAfterSec);

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = verifySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid signature verification request." }, { status: 400 });
  }

  const ok = verifyWalletAuthSignature(parsed.data);
  if (!ok) {
    return NextResponse.json(
      { error: "Wallet signature verification failed or challenge expired." },
      { status: 401 }
    );
  }

  const { value, maxAgeSec } = createSignedSessionCookie(parsed.data.wallet);
  const res = NextResponse.json({
    authenticated: true,
    wallet: parsed.data.wallet,
  });
  res.cookies.set(SESSION_COOKIE_NAME, value, {
    httpOnly: true,
    sameSite: "strict",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: maxAgeSec,
  });
  return res;
}
