import type { MarketRegime, OhlcvBar, XStockPoolConfig } from "../market-data/types.js";

export const CLMM_LADDER_TIERS_USD = [100, 1_000, 5_000, 25_000, 50_000] as const;

export interface ClmmDepthPoint {
  orderSizeUsd: number;
  priceImpactBps: number;
  effectivePriceUsd: number;
  source: "jupiter-live" | "clmm-model";
}

export interface ClmmDepthLadder {
  poolAddress: string;
  ticker: string;
  spotPriceUsd: number;
  points: ClmmDepthPoint[];
  fetchedAt: string;
  source: "jupiter-live" | "clmm-model";
}

export interface AutoTwapPlan {
  orderSizeUsd: number;
  maxSlippageBps: number;
  twapRecommended: boolean;
  sliceCount: number;
  sliceUsd: number;
  intervalSec: number;
  singleShotImpactBps: number;
  slicedImpactBps: number;
  bpsSaved: number;
}

export interface RegimeSlippageEstimate {
  timestampSec: number;
  regime: MarketRegime;
  volumeRatio: number;
  estimatedSlippageBps: number;
  bar: OhlcvBar;
}

export interface ClmmQuoteOptions {
  jupiterBaseUrl?: string;
  fetchFn?: typeof fetch;
  spotPriceUsd?: number;
  poolLiquidityUsd?: number;
  pool?: XStockPoolConfig;
  outputMint?: string;
}
