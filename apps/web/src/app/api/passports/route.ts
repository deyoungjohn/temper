import { NextResponse } from "next/server";
import {
  listPassports,
  mintPassportFromGate,
  type GateEvaluationResult,
} from "@temper/core";

export async function GET() {
  return NextResponse.json({
    attribution: "Solana Onchain Telemetry",
    passports: listPassports(),
  });
}

export async function POST(request: Request) {
  let body: {
    name?: string;
    timeframe?: "15m" | "1h" | "1d";
    evaluation?: GateEvaluationResult;
    signalPriceUsd?: number;
    basisBps?: number;
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  if (!body.evaluation || !body.evaluation.poolAddress || !body.evaluation.scriptSha256) {
    return NextResponse.json(
      { error: "A valid Pre-Flight Gate evaluation is required to mint a Strategy Passport." },
      { status: 400 }
    );
  }

  const passport = await mintPassportFromGate({
    name: body.name?.trim() || "Custom Temper Strategy",
    timeframe: body.timeframe ?? "15m",
    evaluation: body.evaluation,
    signalPriceUsd: Number(body.signalPriceUsd ?? 133.5) || 133.5,
    basisBps: Number(body.basisBps ?? 0) || 0,
  });

  return NextResponse.json({ passport }, { status: 201 });
}
