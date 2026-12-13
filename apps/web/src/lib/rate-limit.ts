import { NextResponse } from "next/server";

interface RateBucket {
  count: number;
  resetAtMs: number;
}

const MAX_TRACKED_KEYS = 2_000;

const globalRateLimiter = globalThis as typeof globalThis & {
  __temperRateBuckets?: Map<string, RateBucket>;
};

function getBuckets(): Map<string, RateBucket> {
  if (!globalRateLimiter.__temperRateBuckets) {
    globalRateLimiter.__temperRateBuckets = new Map<string, RateBucket>();
  }
  return globalRateLimiter.__temperRateBuckets;
}

function getClientIp(request: Request): string {
  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  const xff = request.headers.get("x-forwarded-for");
  if (xff) {
    const parts = xff.split(",").map((s) => s.trim()).filter(Boolean);
    if (parts.length > 0) return parts[parts.length - 1]!;
  }
  return "unknown";
}

export function checkRateLimit(
  request: Request,
  scope: string,
  maxRequests: number,
  windowMs: number
): { allowed: boolean; retryAfterSec: number } {
  const buckets = getBuckets();
  const now = Date.now();
  const key = `${scope}:${getClientIp(request)}`;

  const existing = buckets.get(key);
  if (!existing || now >= existing.resetAtMs) {
    if (!existing && buckets.size >= MAX_TRACKED_KEYS) {
      for (const [k, b] of buckets.entries()) {
        if (now >= b.resetAtMs) buckets.delete(k);
      }
      while (buckets.size >= MAX_TRACKED_KEYS) {
        const oldest = buckets.keys().next().value;
        if (oldest === undefined) break;
        buckets.delete(oldest);
      }
    }
    buckets.set(key, { count: 1, resetAtMs: now + windowMs });
    return { allowed: true, retryAfterSec: 0 };
  }

  if (existing.count >= maxRequests) {
    const retryAfterSec = Math.max(1, Math.ceil((existing.resetAtMs - now) / 1000));
    return { allowed: false, retryAfterSec };
  }

  existing.count += 1;
  return { allowed: true, retryAfterSec: 0 };
}

export function rateLimitExceededResponse(retryAfterSec: number): NextResponse {
  return NextResponse.json(
    { error: "Rate limit exceeded. Please retry shortly." },
    {
      status: 429,
      headers: {
        "Retry-After": String(retryAfterSec),
      },
    }
  );
}
