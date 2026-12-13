import { NextResponse } from "next/server";
import {
  MarketDataClient,
  PineExecutionTimeoutError,
  evaluatePreFlightGateAsync,
  findVerifiedPool,
  type OhlcvTimeframe,
} from "@temper/core";
import { checkRateLimit, rateLimitExceededResponse } from "@/lib/rate-limit";
import { isValidSolanaAddress, MAX_PINE_SOURCE_BYTES } from "@/lib/validation";

interface EvaluateRequestBody {
  source?: string;
  poolAddress?: string;
  timeframe?: OhlcvTimeframe;
}

export async function POST(request: Request) {
  const rl = checkRateLimit(request, "gate:evaluate", 20, 60_000);
  if (!rl.allowed) {
    return rateLimitExceededResponse(rl.retryAfterSec);
  }

  let body: EvaluateRequestBody;
  try {
    body = (await request.json()) as EvaluateRequestBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const source = typeof body?.source === "string" ? body.source : "";
  const poolAddress = typeof body?.poolAddress === "string" ? body.poolAddress.trim() : "";
  const timeframe: OhlcvTimeframe =
    body?.timeframe === "5m" || body?.timeframe === "15m" || body?.timeframe === "1d" ? body.timeframe : "1h";

  if (!source.trim() || !poolAddress) {
    return NextResponse.json(
      { error: "Both source and poolAddress are required." },
      { status: 400 }
    );
  }

  if (Buffer.byteLength(source, "utf8") > MAX_PINE_SOURCE_BYTES) {
    return NextResponse.json(
      { error: `Pine script source exceeds ${MAX_PINE_SOURCE_BYTES} byte limit.` },
      { status: 413 }
    );
  }

  if (!isValidSolanaAddress(poolAddress)) {
    return NextResponse.json(
      { error: "Invalid Solana poolAddress format." },
      { status: 400 }
    );
  }

  const md = new MarketDataClient();
  const pool = findVerifiedPool(poolAddress);
  const [bars, basis, meta] = await Promise.all([
    md.getPoolOhlcv(poolAddress, timeframe),
    md.getBasisSnapshot(poolAddress),
    md.getPoolMetadata(poolAddress).catch(() => null),
  ]);

  const poolLiquidityUsd =
    meta?.reserveInUsd && meta.reserveInUsd > 0
      ? meta.reserveInUsd
      : (pool?.snapshotLiquidityUsd ?? 0);

  try {
    const evaluation = await evaluatePreFlightGateAsync({
      source,
      bars,
      poolAddress,
      timeframe,
      poolLiquidityUsd,
      basisBps: basis.basisBps,
    });
    return NextResponse.json(evaluation);
  } catch (err) {
    if (err instanceof PineExecutionTimeoutError) {
      return NextResponse.json({ error: err.message }, { status: 408 });
    }
    return NextResponse.json({ error: "Pre-flight gate evaluation failed." }, { status: 500 });
  }
}
