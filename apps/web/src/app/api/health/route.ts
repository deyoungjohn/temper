import { NextResponse } from "next/server";

export async function GET() {
  const secretConfigured = Boolean(process.env.TEMPER_WEBHOOK_SECRET?.trim());
  const telemetryConfigured = Boolean((process.env.MARKET_DATA_API_KEY ?? process.env.CG_PRO_API_KEY)?.trim());

  return NextResponse.json({
    status: "ok",
    service: "temper-web",
    webhookMode: secretConfigured ? "LIVE_TRADINGVIEW" : "LOCAL_NO_SUB",
    telemetryMode: telemetryConfigured ? "LIVE_TELEMETRY" : "FIXTURE_FALLBACK",
    uptimeSec: Math.floor(process.uptime()),
    timestampIso: new Date().toISOString(),
  });
}
