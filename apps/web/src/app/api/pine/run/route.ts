import { NextResponse } from "next/server";
import { z } from "zod";
import { checkRateLimit, rateLimitExceededResponse } from "@/lib/rate-limit";
import { lintPineScript, runPineBacktestSandboxed } from "@temper/core";

export const dynamic = "force-dynamic";

const candleSchema = z.object({
  time: z.number().finite(),
  open: z.number().finite(),
  high: z.number().finite(),
  low: z.number().finite(),
  close: z.number().finite(),
  volume: z.number().finite().default(0),
});

const runPineSchema = z.object({
  source: z.string().min(1).max(60_000),
  candles: z.array(candleSchema).min(1).max(2000),
  symbol: z.string().trim().min(1).max(64).default("NVDAx/USDC"),
  timeframe: z.enum(["5m", "15m", "1h", "1d"]).default("1h"),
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
    const lint = lintPineScript(parsed.data.source);
    const result = await runPineBacktestSandboxed(
      parsed.data.source,
      parsed.data.candles,
      {
        symbol: parsed.data.symbol,
        timeframe: parsed.data.timeframe,
        timezone: "UTC",
        currency: "USDC",
      }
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
