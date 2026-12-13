import { NextResponse } from "next/server";
import {
  ALLOWLISTED_ALL_MINTS,
  MarketDataClient,
  buildBlinkMirrorTransaction,
  buildSolanaActionMetadata,
  createCompactMemoReceipt,
  getPassportById,
} from "@temper/core";
import { getCanonicalAppOrigin, isValidSolanaAddress } from "@/lib/validation";
import { checkRateLimit, rateLimitExceededResponse } from "@/lib/rate-limit";

const ACTIONS_CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
  "Access-Control-Allow-Headers":
    "Content-Type, Content-Encoding, Accept-Encoding, X-Accept-Action-Version, X-Accept-Blockchain-Ids",
  "Access-Control-Expose-Headers": "X-Action-Version, X-Blockchain-Ids",
  "X-Action-Version": "2.1.3",
  "X-Blockchain-Ids": "solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp",
  "Content-Type": "application/json",
};

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: ACTIONS_CORS_HEADERS });
}

export async function GET(
  _request: Request,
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

  const origin = getCanonicalAppOrigin();
  const metadata = buildSolanaActionMetadata(passport, origin);
  return NextResponse.json(metadata, { headers: ACTIONS_CORS_HEADERS });
}

export async function POST(
  request: Request,
  context: { params: Promise<{ passportId: string }> }
) {
  const rl = checkRateLimit(request, "actions:mirror", 15, 60_000);
  if (!rl.allowed) return rateLimitExceededResponse(rl.retryAfterSec);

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
  if (!account || !isValidSolanaAddress(account)) {
    return NextResponse.json(
      { message: "Invalid Solana account public key." },
      { status: 400, headers: ACTIONS_CORS_HEADERS }
    );
  }

  const url = new URL(request.url);
  const mode = url.searchParams.get("mode") === "anchor" ? "anchor" : "mirror";
  const amountUsd = Math.min(
    500,
    Math.max(1, Number(url.searchParams.get("amountUsd") ?? 25) || 25)
  );

  // Enforce active, non-expired PASS GATE_PASS before preparing any mirror swap transaction
  if (mode === "mirror") {
    const pass = passport.gatePass;
    const isPassActive =
      passport.gateStatus === "PASS" &&
      pass !== null &&
      pass.status === "ACTIVE" &&
      Date.parse(pass.expiresAt) > Date.now();
    if (!isPassActive) {
      return NextResponse.json(
        {
          message:
            "Risk Firewall blocked mirror: Strategy Passport does not hold an active, non-expired Gate Pass.",
        },
        { status: 422, headers: ACTIONS_CORS_HEADERS }
      );
    }
  }

  const md = new MarketDataClient();
  const basis = await md.getBasisSnapshot(passport.poolAddress);

  // Enforce Risk Firewall ±75 bps basis cap before returning any swap Blink transaction
  if (mode === "mirror" && Math.abs(basis.basisBps) > 75) {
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

  try {
    const outputMint = ALLOWLISTED_ALL_MINTS[passport.ticker];
    const built = await buildBlinkMirrorTransaction({
      account,
      outputMint,
      amountUsd,
      receipt,
      mode,
    });

    const summary =
      built.txKind === "jupiter-swap-with-memo"
        ? `Prepared non-custodial $${amountUsd} USDC → ${passport.ticker} Jupiter Swap V1 + SPL Memo v2 VersionedTransaction (${built.memoBytes}B) · Basis ${basis.basisBps.toFixed(1)} bps.`
        : `Prepared SPL Memo v2 Gate Pass Anchor VersionedTransaction (${built.memoBytes}B) for ${passport.ticker} · Basis ${basis.basisBps.toFixed(1)} bps.`;

    return NextResponse.json(
      {
        type: "transaction",
        transaction: built.transactionBase64,
        txKind: built.txKind,
        message: summary,
      },
      { headers: ACTIONS_CORS_HEADERS }
    );
  } catch (err) {
    console.error("[api/actions/mirror] Build error:", err);
    return NextResponse.json(
      { message: "Failed to construct Solana VersionedTransaction." },
      { status: 400, headers: ACTIONS_CORS_HEADERS }
    );
  }
}
