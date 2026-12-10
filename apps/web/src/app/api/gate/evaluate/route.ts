import { NextResponse } from "next/server";
import {
  MarketDataClient,
  evaluatePreFlightGate,
  findVerifiedPool,
  type OhlcvTimeframe,
} from "@temper/core";

interface EvaluateRequestBody {
  source?: string;
  poolAddress?: string;
  timeframe?: OhlcvTimeframe;
}

export async function POST(request: Request) {
  const body = (await request.json()) as EvaluateRequestBody;
  const source = typeof body.source === "string" ? body.source : "";
  const poolAddress = typeof body.poolAddress === "string" ? body.poolAddress : "";
  const timeframe: OhlcvTimeframe =
    body.timeframe === "15m" || body.timeframe === "1d" ? body.timeframe : "1h";

  if (!source.trim() || !poolAddress.trim()) {
    return NextResponse.json(
      { error: "Both source and poolAddress are required." },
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

  const evaluation = evaluatePreFlightGate({
    source,
    bars,
    poolAddress,
    timeframe,
    poolLiquidityUsd,
    basisBps: basis.basisBps,
  });

  return NextResponse.json(evaluation);
}
