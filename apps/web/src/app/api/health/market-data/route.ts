import { createHash, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { MarketDataClient } from "@temper/core";

function isAuthorizedAdmin(request: Request): boolean {
  const expected = process.env.METRICS_ADMIN_TOKEN?.trim();
  if (!expected) return false;
  const authHeader = request.headers.get("authorization") ?? "";
  const match = /^Bearer\s+(.+)$/i.exec(authHeader.trim());
  if (!match?.[1]) return false;
  const providedDigest = createHash("sha256").update(match[1].trim(), "utf8").digest();
  const expectedDigest = createHash("sha256").update(expected, "utf8").digest();
  return timingSafeEqual(providedDigest, expectedDigest);
}

export async function GET(request: Request) {
  const cg = new MarketDataClient();
  const telemetryMode = cg.hasLiveApiKey ? "live" : "fixture";

  if (!isAuthorizedAdmin(request)) {
    return NextResponse.json({
      attribution: "Solana Onchain Telemetry",
      status: "ok",
      telemetryMode,
    });
  }

  const budget = await cg.getCreditBudget();
  return NextResponse.json({
    attribution: "Solana Onchain Telemetry",
    status: "ok",
    telemetryMode,
    hasLiveApiKey: cg.hasLiveApiKey,
    budget,
  });
}
