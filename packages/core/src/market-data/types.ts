export type OhlcvTimeframe = "5m" | "15m" | "1h" | "1d";

export type MarketRegime = "US_MARKET_HOURS" | "EXTENDED_HOURS" | "WEEKEND_CLOSED";

export interface OhlcvBar {
  timestampSec: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volumeUsd: number;
  regime: MarketRegime;
}

export interface XStockPoolConfig {
  ticker: string;
  pairLabel: string;
  dex: string;
  poolAddress: string;
  tier: "primary" | "secondary";
  quoteSymbol: "USDC" | "SOL";
  snapshotLiquidityUsd: number;
  snapshotVolume24hUsd: number;
  globalRefSymbol: string;
  issuer?: "xStocks" | "Backpack" | "PreStocks";
}

export interface PoolMetadata {
  poolAddress: string;
  name: string;
  baseSymbol: string;
  quoteSymbol: string;
  dexId: string;
  baseTokenPriceUsd: number;
  reserveInUsd: number;
  volume24hUsd: number;
  priceChange24hPct: number;
  source: "market-data-live" | "fixture";
  fetchedAtIso: string;
}

export interface PoolTrade {
  txHash: string;
  timestampSec: number;
  side: "buy" | "sell";
  volumeUsd: number;
  priceUsd: number;
}

export interface BasisSnapshot {
  poolAddress: string;
  ticker: string;
  solanaPoolPriceUsd: number;
  globalRefPriceUsd: number;
  basisBps: number;
  regime: MarketRegime;
  timestampSec: number;
  source: "market-data-live" | "fixture";
}

export interface CreditBudgetStatus {
  plan: string;
  monthlyCallCredits: number;
  currentRemainingMonthlyCredits: number;
  currentTotalMonthlyCalls: number;
  rateLimitRpm: number;
  source: "market-data-live" | "fixture-fallback";
  polledAtIso: string;
}

export interface PoolSearchResult {
  poolAddress: string;
  name: string;
  baseSymbol: string;
  quoteSymbol: string;
  dexId: string;
  reserveInUsd: number;
  volume24hUsd: number;
}
