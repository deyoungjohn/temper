import { NextResponse } from "next/server";
import { z } from "zod";
import { requireWalletSession } from "@/lib/auth";
import { checkRateLimit, rateLimitExceededResponse } from "@/lib/rate-limit";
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
    const rl = checkRateLimit(req, "bots:patch", 20, 60_000);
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

    const nextStatus =
      parsed.data.status ??
      (parsed.data.setupSignature && existing.status === "PAUSED" ? "ACTIVE" : undefined);

    const updated = updateBotStatus(id, {
      status: nextStatus,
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
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const rl = checkRateLimit(req, "bots:delete", 20, 60_000);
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

  const removed = deleteBot(id);
  if (!removed) {
    return NextResponse.json({ error: "Bot not found." }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}
