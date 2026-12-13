import { NextResponse } from "next/server";
import {
  getOrFetchEquityIcon,
  isAllowlistedEquityMint,
} from "@/lib/equity-icon-cache";

export const runtime = "nodejs";

export async function GET(
  _request: Request,
  context: { params: Promise<{ mint: string }> }
) {
  const { mint } = await context.params;
  if (!mint || !isAllowlistedEquityMint(mint)) {
    return new NextResponse(null, { status: 404 });
  }

  const icon = await getOrFetchEquityIcon(mint);
  if (!icon) {
    return new NextResponse(null, {
      status: 404,
      headers: {
        "Cache-Control": "public, max-age=300",
      },
    });
  }

  return new NextResponse(new Uint8Array(icon.buffer), {
    status: 200,
    headers: {
      "Content-Type": icon.contentType,
      "Cache-Control": "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
      "X-Icon-Cache": icon.cacheState,
    },
  });
}
