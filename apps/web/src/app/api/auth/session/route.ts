import { NextResponse } from "next/server";
import { SESSION_COOKIE_NAME, requireWalletSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET() {
  const session = await requireWalletSession();
  return NextResponse.json({
    authenticated: Boolean(session),
    wallet: session?.wallet ?? null,
  });
}

export async function DELETE() {
  const res = NextResponse.json({ authenticated: false, wallet: null });
  res.cookies.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "strict",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
  return res;
}
