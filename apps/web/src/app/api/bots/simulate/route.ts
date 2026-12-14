import { NextResponse } from "next/server";
import { z } from "zod";
import { checkRateLimit, rateLimitExceededResponse } from "@/lib/rate-limit";
import { simulateOneCycle } from "@temper/core";

export const dynamic = "force-dynamic";

const SOLANA_PUBKEY_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

const simulateSchema = z.object({
  poolAddress: z.string().trim().regex(SOLANA_PUBKEY_RE),
  timeframe: z.enum(["5m", "15m", "1h", "1d"]).default("5m"),
  fundingAsset: z.enum(["SOL", "USDC"]).default("SOL"),
  tradeDirection: z.enum(["AUTO", "BUY", "SELL"]).default("AUTO"),
  frequencySec: z.number().int().min(15).max(86_400).nullable().optional(),
  orderUsd: z.number().min(0.5).max(10_000),
  dailySpendCapUsd: z.number().min(0.5).max(100_000),
  maxBasisBps: z.number().int().min(10).max(500).default(75),
  source: z.string().min(10).max(50_000),
  ownerWallet: z.string().trim().regex(SOLANA_PUBKEY_RE).nullable().optional(),
});

export async function POST(req: Request) {
  try {
    const rl = checkRateLimit(req, "bots:simulate", 20, 60_000);
    if (!rl.allowed) return rateLimitExceededResponse(rl.retryAfterSec);

    const body = await req.json().catch(() => null);
    const parsed = simulateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid simulation parameters." },
        { status: 400 }
      );
    }

    const simulation = await simulateOneCycle({
      poolAddress: parsed.data.poolAddress,
      timeframe: parsed.data.timeframe,
      fundingAsset: parsed.data.fundingAsset,
      tradeDirection: parsed.data.tradeDirection,
      frequencySec: parsed.data.frequencySec ?? null,
      orderUsd: parsed.data.orderUsd,
      dailySpendCapUsd: parsed.data.dailySpendCapUsd,
      maxBasisBps: parsed.data.maxBasisBps,
      source: parsed.data.source,
      ownerWallet: parsed.data.ownerWallet ?? null,
    });

    return NextResponse.json({ simulation });
  } catch {
    return NextResponse.json(
      { error: "Unable to run 1-cycle simulation right now." },
      { status: 500 }
    );
  }
}
