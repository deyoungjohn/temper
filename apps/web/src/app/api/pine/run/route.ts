import { NextResponse } from "next/server";
import { z } from "zod";
import { checkRateLimit, rateLimitExceededResponse } from "@/lib/rate-limit";
import {
  MarketDataClient,
  lintPineScript,
  runPineBacktestSandboxed,
  type PineCandle,
} from "@temper/core";

export const dynamic = "force-dynamic";

const SOLANA_ADDRESS_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

const candleSchema = z.object({
  time: z.number().finite(),
  open: z.number().finite(),
  high: z.number().finite(),
  low: z.number().finite(),
  close: z.number().finite(),
  volume: z.number().finite().default(0),
});

const runPineSchema = z
  .object({
    source: z.string().min(1).max(60_000),
    poolAddress: z.string().trim().regex(SOLANA_ADDRESS_RE).optional(),
    candles: z.array(candleSchema).min(1).max(2000).optional(),
    symbol: z.string().trim().min(1).max(64).default("NVDAx/USDC"),
    timeframe: z.enum(["5m", "15m", "1h", "1d"]).default("1h"),
  })
  .refine((d) => Boolean(d.poolAddress || (d.candles && d.candles.length > 0)), {
    message: "Either poolAddress or candles is required.",
  });

export async function POST(req: Request) {
  try {
    const rl = checkRateLimit(req, "pine:run", 30, 60_000);
    if (!rl.allowed) return rateLimitExceededResponse(rl.retryAfterSec);

    const body = await req.json().catch(() => null);
    const parsed = runPineSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid Pine execution payload." },
        { status: 400 }
      );
    }

    const startedAt = Date.now();
    let candles: PineCandle[];
    if (parsed.data.poolAddress) {
      const md = new MarketDataClient();
      const bars = await md.getPoolOhlcv(parsed.data.poolAddress, parsed.data.timeframe);
      candles = bars.map((b) => ({
        time: b.timestampSec,
        open: b.open,
        high: b.high,
        low: b.low,
        close: b.close,
        volume: b.volumeUsd,
      }));
    } else {
      candles = parsed.data.candles ?? [];
    }

    if (candles.length === 0) {
      return NextResponse.json(
        { error: "No candles available for the selected equity pool." },
        { status: 400 }
      );
    }

    const lint = lintPineScript(parsed.data.source);
    const result = await runPineBacktestSandboxed(
      parsed.data.source,
      candles,
      {
        symbol: parsed.data.symbol,
        timeframe: parsed.data.timeframe,
        timezone: "UTC",
        currency: "USDC",
      },
      8_000
    );
    const durationMs = Math.max(1, Date.now() - startedAt);

    return NextResponse.json({ lint, result, durationMs });
  } catch {
    return NextResponse.json(
      { error: "Pine sandbox execution failed." },
      { status: 500 }
    );
  }
}
