import { NextResponse } from "next/server";
import { recordPassportAnchorSignature } from "@temper/core";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  let body: { signature?: string };
  try {
    body = (await request.json()) as { signature?: string };
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const signature = typeof body.signature === "string" ? body.signature.trim() : "";
  if (!signature) {
    return NextResponse.json(
      { error: "A Solana transaction signature is required." },
      { status: 400 }
    );
  }

  try {
    const updated = recordPassportAnchorSignature(id, signature);
    if (!updated) {
      return NextResponse.json({ error: `Passport "${id}" not found.` }, { status: 404 });
    }
    return NextResponse.json({
      passport: updated,
      solscanUrl: `https://solscan.io/tx/${updated.solscanMemoTxSignature}`,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Invalid Solana signature.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
