import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { requireWalletSession } from "@/lib/auth";
import { checkRateLimit, rateLimitExceededResponse } from "@/lib/rate-limit";
import {
  USDC_MINT_ADDRESS,
  WSOL_MINT_ADDRESS,
  buildAndSimulateBotSetupTx,
  derivePolicyPdaBase58,
  encryptPineScript,
  findVerifiedPool,
  getWorkerPublicConfig,
  lintPineScript,
  listPublicBots,
  resolveEquityMintForTicker,
  sha256Script,
  toPublicBotRecord,
  upsertBot,
} from "@temper/core";

export const dynamic = "force-dynamic";

const SOLANA_PUBKEY_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

const createBotSchema = z.object({
  name: z.string().trim().min(2).max(80),
  ownerWallet: z.string().trim().regex(SOLANA_PUBKEY_RE),
  poolAddress: z.string().trim().regex(SOLANA_PUBKEY_RE),
  timeframe: z.enum(["5m", "15m", "1h", "1d"]).default("1h"),
  fundingAsset: z.enum(["SOL", "USDC"]).default("SOL"),
  tradeDirection: z.enum(["AUTO", "BUY", "SELL"]).default("AUTO"),
  frequencySec: z.number().int().min(15).max(86_400).nullable().optional(),
  orderUsd: z.number().min(0.5).max(10_000),
  maxOrderUsd: z.number().min(0.5).max(25_000),
  dailySpendCapUsd: z.number().min(0.5).max(100_000),
  maxBasisBps: z.number().int().min(10).max(500).default(75),
  maxDrawdownPct: z.number().min(1).max(50).default(10),
  executionMode: z.enum(["LIVE", "PAPER"]).default("PAPER"),
  source: z.string().min(10).max(50_000),
});

export async function GET(req: Request) {
  const rl = checkRateLimit(req, "bots:list", 60, 60_000);
  if (!rl.allowed) return rateLimitExceededResponse(rl.retryAfterSec);

  const session = await requireWalletSession();
  const url = new URL(req.url);
  const requestedWallet = url.searchParams.get("wallet")?.trim() ?? "";
  const validRequestedWallet = SOLANA_PUBKEY_RE.test(requestedWallet)
    ? requestedWallet
    : null;

  const targetWallet = session?.wallet ?? validRequestedWallet;
  const bots = targetWallet
    ? listPublicBots().filter((b) => b.ownerWallet === targetWallet)
    : [];
  return NextResponse.json({
    bots,
    authenticated: Boolean(session),
    config: getWorkerPublicConfig(),
  });
}

export async function POST(req: Request) {
  try {
    const rl = checkRateLimit(req, "bots:create", 15, 60_000);
    if (!rl.allowed) return rateLimitExceededResponse(rl.retryAfterSec);

    const session = await requireWalletSession();
    if (!session) {
      return NextResponse.json(
        { error: "Wallet signature authentication required." },
        { status: 401 }
      );
    }

    const body = await req.json();
    const parsed = createBotSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid bot configuration. Please verify wallet address, pool, and risk caps." },
        { status: 400 }
      );
    }

    const input = parsed.data;
    if (input.ownerWallet !== session.wallet) {
      return NextResponse.json(
        { error: "Authenticated wallet does not match bot owner wallet." },
        { status: 403 }
      );
    }
    const pool = findVerifiedPool(input.poolAddress);
    if (!pool) {
      return NextResponse.json(
        { error: "Selected pool is not on the curated tokenized equity allowlist." },
        { status: 400 }
      );
    }

    const outputMint = resolveEquityMintForTicker(pool.ticker);
    if (!outputMint) {
      return NextResponse.json(
        { error: "Tokenized equity mint address is unavailable for this pool." },
        { status: 400 }
      );
    }

    const lint = lintPineScript(input.source);
    if (lint.blocksLiveGate) {
      return NextResponse.json(
        { error: "Strategy failed static risk linting. Fix blocking traps before deploying." },
        { status: 400 }
      );
    }

    const workerCfg = getWorkerPublicConfig();
    const policyId = BigInt(Date.now());
    const policyPda = derivePolicyPdaBase58(input.ownerWallet, policyId, workerCfg.programId);
    const scriptSha256 = sha256Script(input.source);
    const encryptedScript = encryptPineScript(input.source, input.ownerWallet);
    const nowIso = new Date().toISOString();

    const resolvedOrderUsd = Number(input.orderUsd.toFixed(2));
    const resolvedMaxOrderUsd = Number(Math.max(input.orderUsd, input.maxOrderUsd).toFixed(2));
    const resolvedDailySpendCapUsd = Number(
      Math.max(input.orderUsd, input.dailySpendCapUsd).toFixed(2)
    );

    let unsignedSetupTransaction: string | null = null;
    if (input.executionMode === "LIVE") {
      const setupResult = await buildAndSimulateBotSetupTx({
        ownerWallet: input.ownerWallet,
        policyId,
        delegatePubkey: workerCfg.delegatePubkey,
        oraclePubkey: workerCfg.oraclePubkey,
        fundingAsset: input.fundingAsset,
        outputMint,
        tradeDirection: input.tradeDirection,
        maxOrderUsd: resolvedMaxOrderUsd,
        dailySpendCapUsd: resolvedDailySpendCapUsd,
        maxBasisBps: input.maxBasisBps,
        scriptSha256,
        programId: workerCfg.programId,
      });
      if (setupResult.simulationError || !setupResult.transaction) {
        return NextResponse.json(
          {
            error:
              setupResult.simulationError ??
              "Unable to prepare onchain Policy PDA transaction. Please try again.",
          },
          { status: 400 }
        );
      }
      unsignedSetupTransaction = setupResult.transaction;
    }

    const bot = upsertBot({
      id: `bot_${randomUUID().slice(0, 10)}`,
      name: input.name,
      ownerWallet: input.ownerWallet,
      policyId: policyId.toString(),
      policyPda,
      programId: workerCfg.programId,
      delegatePubkey: workerCfg.delegatePubkey,
      oraclePubkey: workerCfg.oraclePubkey,
      fundingAsset: input.fundingAsset,
      inputMint: input.fundingAsset === "SOL" ? WSOL_MINT_ADDRESS : USDC_MINT_ADDRESS,
      outputMint,
      ticker: pool.ticker,
      poolAddress: pool.poolAddress,
      timeframe: input.timeframe,
      tradeDirection: input.tradeDirection,
      frequencySec: input.frequencySec ?? null,
      orderUsd: resolvedOrderUsd,
      maxOrderUsd: resolvedMaxOrderUsd,
      dailySpendCapUsd: resolvedDailySpendCapUsd,
      maxBasisBps: input.maxBasisBps,
      maxDrawdownPct: Number(input.maxDrawdownPct.toFixed(2)),
      scriptSha256,
      encryptedScript,
      // LIVE bots remain PAUSED until the owner signs & submits the onchain Policy PDA tx
      status: input.executionMode === "LIVE" ? "PAUSED" : "ACTIVE",
      executionMode: input.executionMode,
      setupSignature: null,
      revokeSignature: null,
      lastEvaluatedAt: null,
      lastBarTimeSec: null,
      dailySpentUsd: 0,
      totalExecutions: 0,
      executions: [],
      createdAt: nowIso,
      updatedAt: nowIso,
    });

    return NextResponse.json(
      {
        bot: toPublicBotRecord(bot),
        unsignedSetupTransaction,
      },
      { status: 201 }
    );
  } catch {
    return NextResponse.json(
      { error: "Unable to create automated trading bot right now." },
      { status: 500 }
    );
  }
}
