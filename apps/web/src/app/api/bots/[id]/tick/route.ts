import { NextResponse } from "next/server";
import { executeBotTick, getBotById, toPublicBotRecord } from "@temper/core";

export const dynamic = "force-dynamic";

export async function POST(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const existing = getBotById(id);
    if (!existing) {
      return NextResponse.json({ error: "Bot not found." }, { status: 404 });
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
