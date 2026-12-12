import { NextResponse } from "next/server";
import { z } from "zod";
import {
  buildUnsignedBotRevokeTxBase64,
  deleteBot,
  getBotById,
  toPublicBotRecord,
  updateBotStatus,
} from "@temper/core";

export const dynamic = "force-dynamic";

const patchBotSchema = z.object({
  status: z.enum(["ACTIVE", "PAUSED", "REVOKED"]).optional(),
  executionMode: z.enum(["LIVE", "PAPER"]).optional(),
  setupSignature: z.string().trim().min(32).max(128).optional(),
  revokeSignature: z.string().trim().min(32).max(128).optional(),
  buildRevokeTx: z.boolean().optional(),
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const existing = getBotById(id);
    if (!existing) {
      return NextResponse.json({ error: "Bot not found." }, { status: 404 });
    }

    const body = await req.json();
    const parsed = patchBotSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid bot update request." }, { status: 400 });
    }

    if (parsed.data.buildRevokeTx) {
      const unsignedRevokeTransaction = await buildUnsignedBotRevokeTxBase64({
        ownerWallet: existing.ownerWallet,
        policyPda: existing.policyPda,
        programId: existing.programId,
      });
      return NextResponse.json({ unsignedRevokeTransaction });
    }

    const updated = updateBotStatus(id, {
      status: parsed.data.status,
      executionMode: parsed.data.executionMode,
      setupSignature: parsed.data.setupSignature,
      revokeSignature: parsed.data.revokeSignature,
    });
    if (!updated) {
      return NextResponse.json({ error: "Bot not found." }, { status: 404 });
    }

    return NextResponse.json({ bot: toPublicBotRecord(updated) });
  } catch {
    return NextResponse.json(
      { error: "Unable to update bot status right now." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const removed = deleteBot(id);
  if (!removed) {
    return NextResponse.json({ error: "Bot not found." }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}
