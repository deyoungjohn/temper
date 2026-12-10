import { NextResponse } from "next/server";
import {
  MarketDataClient,
  buildSolanaActionMetadata,
  createCompactMemoReceipt,
  getPassportById,
  serializeMemoReceipt,
} from "@temper/core";

const ACTIONS_CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET,POST,PUT,OPTIONS",
  "Access-Control-Allow-Headers":
    "Content-Type, Authorization, Content-Encoding, Accept-Encoding, X-Accept-Action-Version, X-Accept-Blockchain-Ids",
  "Access-Control-Expose-Headers": "X-Action-Version, X-Blockchain-Ids",
  "X-Action-Version": "2.1.3",
  "X-Blockchain-Ids": "solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp",
  "Content-Type": "application/json",
};

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: ACTIONS_CORS_HEADERS });
}

export async function GET(
  request: Request,
  context: { params: Promise<{ passportId: string }> }
) {
  const { passportId } = await context.params;
  const passport = getPassportById(passportId);
  if (!passport) {
    return NextResponse.json(
      { message: `Strategy Passport "${passportId}" not found.` },
      { status: 404, headers: ACTIONS_CORS_HEADERS }
    );
  }

  const origin = new URL(request.url).origin;
  const metadata = buildSolanaActionMetadata(passport, origin);
  return NextResponse.json(metadata, { headers: ACTIONS_CORS_HEADERS });
}

export async function POST(
  request: Request,
  context: { params: Promise<{ passportId: string }> }
) {
  const { passportId } = await context.params;
  const passport = getPassportById(passportId);
  if (!passport) {
    return NextResponse.json(
      { message: `Strategy Passport "${passportId}" not found.` },
      { status: 404, headers: ACTIONS_CORS_HEADERS }
    );
  }

  let body: { account?: string };
  try {
    body = (await request.json()) as { account?: string };
  } catch {
    return NextResponse.json(
      { message: "Invalid JSON body; expected { account }." },
      { status: 400, headers: ACTIONS_CORS_HEADERS }
    );
  }

  const account = typeof body.account === "string" ? body.account.trim() : "";
  if (!account || account.length < 32 || account.length > 48) {
    return NextResponse.json(
      { message: "Invalid Solana account public key." },
      { status: 400, headers: ACTIONS_CORS_HEADERS }
    );
  }

  const url = new URL(request.url);
  const amountUsd = Math.min(
    500,
    Math.max(1, Number(url.searchParams.get("amountUsd") ?? 25) || 25)
  );

  const md = new MarketDataClient();
  const basis = await md.getBasisSnapshot(passport.poolAddress);

  // Enforce Risk Firewall ±75 bps basis cap before returning any Blink transaction
  if (Math.abs(basis.basisBps) > 75) {
    return NextResponse.json(
      {
        message: `Risk Firewall BLOCKED Blink mirror: live basis spread (${basis.basisBps.toFixed(1)} bps) exceeds ±75 bps cap.`,
      },
      { status: 422, headers: ACTIONS_CORS_HEADERS }
    );
  }

  const receipt = createCompactMemoReceipt({
    pool: passport.poolAddress,
    scriptSha256: passport.scriptSha256,
    gatePassId: passport.gatePass?.id ?? passport.id,
    thresholdsFingerprint: passport.thresholdsFingerprint,
    signalPriceUsd: basis.solanaPoolPriceUsd || passport.latestShadow.pineBarClosePx,
    simPriceUsd: passport.latestShadow.simulatedClmmFillPx,
    jupPriceUsd: passport.latestShadow.actualJupiterFillPx,
    dragBps: passport.latestShadow.jupVsSignalBps,
    basisBps: basis.basisBps,
    mode: "ask",
  });
  const serialized = serializeMemoReceipt(receipt);

  // Build an unsigned Solana Action envelope (Memo receipt payload + Blink spec fields)
  const unsignedEnvelope = Buffer.from(
    JSON.stringify({
      type: "temper-blink-unsigned-memo-v2",
      feePayer: account,
      pool: passport.poolAddress,
      ticker: passport.ticker,
      amountUsd,
      memoProgram: "MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr",
      memo: serialized,
    }),
    "utf8"
  ).toString("base64");

  return NextResponse.json(
    {
      type: "transaction",
      transaction: unsignedEnvelope,
      message: `Prepared non-custodial $${amountUsd} USDC → ${passport.ticker} mirror with SPL Memo v2 (${Buffer.byteLength(serialized, "utf8")} bytes) · Basis ${basis.basisBps.toFixed(1)} bps.`,
    },
    { headers: ACTIONS_CORS_HEADERS }
  );
}
