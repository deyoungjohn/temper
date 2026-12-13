import { NextResponse } from "next/server";
import { executeBotTick, getBotById, toPublicBotRecord } from "@temper/core";
import { requireWalletSession } from "@/lib/auth";
import { checkRateLimit, rateLimitExceededResponse } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const rl = checkRateLimit(req, "bots:tick", 6, 60_000);
    if (!rl.allowed) return rateLimitExceededResponse(rl.retryAfterSec);

    const session = await requireWalletSession();
    if (!session) {
      return NextResponse.json(
        { error: "Wallet signature authentication required." },
        { status: 401 }
      );
    }

    const { id } = await context.params;
    const existing = getBotById(id);
    if (!existing) {
      return NextResponse.json({ error: "Bot not found." }, { status: 404 });
    }
    if (existing.ownerWallet !== session.wallet) {
      return NextResponse.json({ error: "Forbidden." }, { status: 403 });
    }

    const execution = await executeBotTick(id, { force: true });
    const refreshed = getBotById(id);

    return NextResponse.json({
      execution,
      bot: refreshed ? toPublicBotRecord(refreshed) : null,
    });
  } catch (err) {
    console.error("[api/bots/tick] Execution error:", err);
    return NextResponse.json(
      { error: "Bot tick execution failed. Check RPC and risk firewall settings." },
      { status: 500 }
    );
  }
}
