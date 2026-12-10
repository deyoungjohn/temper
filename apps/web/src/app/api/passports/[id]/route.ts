import { NextResponse } from "next/server";
import { getPassportById } from "@temper/core";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const passport = getPassportById(id);
  if (!passport) {
    return NextResponse.json(
      { error: `Passport "${id}" not found.` },
      { status: 404 }
    );
  }
  return NextResponse.json({
    attribution: "Solana Onchain Telemetry",
    passport,
  });
}
