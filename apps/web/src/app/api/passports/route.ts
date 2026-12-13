import { NextResponse } from "next/server";
import {
  MarketDataClient,
  PineExecutionTimeoutError,
  evaluatePreFlightGateAsync,
  findVerifiedPool,
  listPassports,
  mintPassportFromGate,
  type OhlcvTimeframe,
} from "@temper/core";
import { checkRateLimit, rateLimitExceededResponse } from "@/lib/rate-limit";
import { isValidSolanaAddress, MAX_PINE_SOURCE_BYTES } from "@/lib/validation";

const ALLOWED_TIMEFRAMES = new Set<OhlcvTimeframe>(["5m", "15m", "1h", "1d"]);

export async function GET() {
  return NextResponse.json({
    attribution: "Solana Onchain Telemetry",
    passports: listPassports(),
  });
}

export async function POST(request: Request) {
  const rl = checkRateLimit(request, "passports:mint", 15, 60_000);
  if (!rl.allowed) {
    return rateLimitExceededResponse(rl.retryAfterSec);
  }

  let body: {
    name?: string;
    source?: string;
    poolAddress?: string;
    timeframe?: OhlcvTimeframe;
  };
  try {
    body = (await request.json()) as {
      name?: string;
      source?: string;
      poolAddress?: string;
      timeframe?: OhlcvTimeframe;
    };
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const source = typeof body.source === "string" ? body.source : "";
  const poolAddress = typeof body.poolAddress === "string" ? body.poolAddress.trim() : "";
  const timeframe: OhlcvTimeframe =
    body.timeframe && ALLOWED_TIMEFRAMES.has(body.timeframe) ? body.timeframe : "1h";

  if (!source.trim() || !poolAddress) {
    return NextResponse.json(
      {
        error:
          "Server-side passport minting requires Pine script source and a valid Solana poolAddress.",
      },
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

  // Re-evaluate Pre-Flight Gate strictly on the server so clients cannot forge PASS evaluations.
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

  let evaluation;
  try {
    evaluation = await evaluatePreFlightGateAsync({
      source,
      bars,
      poolAddress,
      timeframe,
      poolLiquidityUsd,
      basisBps: basis.basisBps,
    });
  } catch (err) {
    if (err instanceof PineExecutionTimeoutError) {
      return NextResponse.json({ error: err.message }, { status: 408 });
    }
    return NextResponse.json({ error: "Pre-flight gate evaluation failed." }, { status: 500 });
  }

  if (!evaluation.passed || !evaluation.gatePass) {
    return NextResponse.json(
      {
        error: "Preflight Gate did not pass server-side evaluation; passport minting rejected.",
        evaluation,
      },
      { status: 422 }
    );
  }

  const latestBarClose = bars[bars.length - 1]?.close;
  const signalPriceUsd =
    latestBarClose && latestBarClose > 0
      ? latestBarClose
      : basis.solanaPoolPriceUsd > 0
        ? basis.solanaPoolPriceUsd
        : 133.5;

  const passport = await mintPassportFromGate({
    name: body.name?.trim().slice(0, 120) || "Custom Temper Strategy",
    timeframe,
    evaluation,
    signalPriceUsd,
    basisBps: basis.basisBps,
  });

  return NextResponse.json({ passport }, { status: 201 });
}
