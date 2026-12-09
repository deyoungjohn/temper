import type { MarketRegime } from "./types.js";

/**
 * Computes cross-venue basis spread in basis points (bps):
 * ((solanaPoolPriceUsd - globalRefPriceUsd) / globalRefPriceUsd) * 10_000
 */
export function computeBasisBps(solanaPoolPriceUsd: number, globalRefPriceUsd: number): number {
  if (!Number.isFinite(solanaPoolPriceUsd) || !Number.isFinite(globalRefPriceUsd) || globalRefPriceUsd <= 0) {
    throw new RangeError("Both solanaPoolPriceUsd and globalRefPriceUsd must be positive finite numbers");
  }
  const raw = ((solanaPoolPriceUsd - globalRefPriceUsd) / globalRefPriceUsd) * 10_000;
  return Math.round(raw * 100) / 100;
}

/**
 * Classifies a UTC Unix timestamp (seconds) into market regime:
 * - WEEKEND_CLOSED: Saturday (6) or Sunday (0) UTC
 * - US_MARKET_HOURS: Monday–Friday 14:30–21:00 UTC
 * - EXTENDED_HOURS: Monday–Friday outside 14:30–21:00 UTC
 */
export function classifyMarketRegime(timestampSec: number): MarketRegime {
  const d = new Date(timestampSec * 1000);
  const day = d.getUTCDay();
  if (day === 0 || day === 6) {
    return "WEEKEND_CLOSED";
  }
  const minutesUtc = d.getUTCHours() * 60 + d.getUTCMinutes();
  const marketOpenMinutes = 14 * 60 + 30; // 14:30 UTC
  const marketCloseMinutes = 21 * 60; // 21:00 UTC
  if (minutesUtc >= marketOpenMinutes && minutesUtc < marketCloseMinutes) {
    return "US_MARKET_HOURS";
  }
  return "EXTENDED_HOURS";
}
