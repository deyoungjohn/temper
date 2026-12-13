import type { MarketRegime, OhlcvBar, XStockPoolConfig } from "../market-data/types.js";
import { findVerifiedPool } from "../market-data/registry.js";
import {
  CLMM_LADDER_TIERS_USD,
  type AutoTwapPlan,
  type ClmmDepthLadder,
  type ClmmDepthPoint,
  type ClmmQuoteOptions,
} from "./types.js";

const USDC_MINT = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const SOLANA_BASE58_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const OUTBOUND_FETCH_TIMEOUT_MS = 8_000;

function computeModelImpactBps(orderSizeUsd: number, poolLiquidityUsd: number): number {
  const safeLiq = Math.max(poolLiquidityUsd, 50_000);
  // Concentrated liquidity impact scales nonlinearly with order size vs active depth
  const activeDepthUsd = safeLiq * 0.04;
  const ratio = orderSizeUsd / activeDepthUsd;
  const rawBps = ratio * 100 + Math.pow(ratio, 1.35) * 42;
  return Number(Math.max(0.01, Math.min(2500, rawBps)).toFixed(2));
}

export async function fetchClmmDepthLadder(
  poolAddress: string,
  options: ClmmQuoteOptions = {}
): Promise<ClmmDepthLadder> {
  const pool: XStockPoolConfig | undefined = options.pool ?? findVerifiedPool(poolAddress);
  const ticker = pool?.ticker ?? "xStock";
  const spotPriceUsd = options.spotPriceUsd ?? 130;
  const liquidityUsd =
    options.poolLiquidityUsd && options.poolLiquidityUsd > 0
      ? options.poolLiquidityUsd
      : (pool?.snapshotLiquidityUsd ?? 1_500_000);

  const rawJupBase = (
    options.jupiterBaseUrl ??
    process.env.JUPITER_API_BASE_URL ??
    "https://api.jup.ag/swap/v1"
  ).replace(/\/+$/, "");
  // Migrate legacy quote-api.jup.ag default transparently to Swap V1
  const jupBase = rawJupBase.includes("quote-api.jup.ag")
    ? "https://api.jup.ag/swap/v1"
    : rawJupBase;
  const quotePath = jupBase.endsWith("/swap/v1") || jupBase.endsWith("/v6") ? "/quote" : "/swap/v1/quote";
  const jupApiKey = process.env.JUPITER_API_KEY?.trim();
  const fetchFn = options.fetchFn ?? fetch;

  if (jupBase && options.outputMint && SOLANA_BASE58_RE.test(options.outputMint) && options.fetchFn) {
    try {
      const headers: Record<string, string> = { accept: "application/json" };
      if (jupApiKey) headers["x-api-key"] = jupApiKey;

      const points = await Promise.all(
        CLMM_LADDER_TIERS_USD.map(async (orderSizeUsd): Promise<ClmmDepthPoint> => {
          const amountBaseUnits = Math.round(orderSizeUsd * 1_000_000);
          const qs = new URLSearchParams({
            inputMint: USDC_MINT,
            outputMint: options.outputMint!,
            amount: String(amountBaseUnits),
            slippageBps: "50",
          });
          const url = `${jupBase}${quotePath}?${qs.toString()}`;
          const res = await fetchFn(url, {
            headers,
            redirect: "error",
            signal: AbortSignal.timeout(OUTBOUND_FETCH_TIMEOUT_MS),
          });
          if (!res.ok) {
            throw new Error(`Jupiter HTTP ${res.status}`);
          }
          const json = (await res.json()) as { priceImpactPct?: string | number };
          const pct = Number(json.priceImpactPct ?? 0);
          const priceImpactBps = Number((Math.abs(pct) * 10_000).toFixed(2));
          return {
            orderSizeUsd,
            priceImpactBps,
            effectivePriceUsd: Number((spotPriceUsd * (1 + priceImpactBps / 10_000)).toFixed(4)),
            source: "jupiter-live",
          };
        })
      );

      return {
        poolAddress,
        ticker,
        spotPriceUsd,
        points,
        fetchedAt: new Date().toISOString(),
        source: "jupiter-live",
      };
    } catch {
      // Fall back cleanly to deterministic CLMM model below
    }
  }

  const points: ClmmDepthPoint[] = CLMM_LADDER_TIERS_USD.map((orderSizeUsd) => {
    const priceImpactBps = computeModelImpactBps(orderSizeUsd, liquidityUsd);
    return {
      orderSizeUsd,
      priceImpactBps,
      effectivePriceUsd: Number((spotPriceUsd * (1 + priceImpactBps / 10_000)).toFixed(4)),
      source: "clmm-model",
    };
  });

  return {
    poolAddress,
    ticker,
    spotPriceUsd,
    points,
    fetchedAt: new Date().toISOString(),
    source: "clmm-model",
  };
}

export function interpolateSlippageBps(ladder: ClmmDepthLadder, orderSizeUsd: number): number {
  const pts = [...ladder.points].sort((a, b) => a.orderSizeUsd - b.orderSizeUsd);
  if (pts.length === 0) return 0;
  if (orderSizeUsd <= pts[0]!.orderSizeUsd) {
    return Number(((pts[0]!.priceImpactBps * orderSizeUsd) / pts[0]!.orderSizeUsd).toFixed(2));
  }

  for (let i = 1; i < pts.length; i++) {
    const prev = pts[i - 1]!;
    const curr = pts[i]!;
    if (orderSizeUsd <= curr.orderSizeUsd) {
      const t = (orderSizeUsd - prev.orderSizeUsd) / (curr.orderSizeUsd - prev.orderSizeUsd);
      return Number((prev.priceImpactBps + t * (curr.priceImpactBps - prev.priceImpactBps)).toFixed(2));
    }
  }

  const last = pts[pts.length - 1]!;
  return Number((last.priceImpactBps * (orderSizeUsd / last.orderSizeUsd)).toFixed(2));
}

export function planAutoTwap(
  orderSizeUsd: number,
  ladder: ClmmDepthLadder,
  maxSlippageBps = 50
): AutoTwapPlan {
  const safeOrder = Math.max(10, orderSizeUsd);
  const singleShotImpactBps = interpolateSlippageBps(ladder, safeOrder);

  if (singleShotImpactBps <= maxSlippageBps) {
    return {
      orderSizeUsd: safeOrder,
      maxSlippageBps,
      twapRecommended: false,
      sliceCount: 1,
      sliceUsd: safeOrder,
      intervalSec: 0,
      singleShotImpactBps,
      slicedImpactBps: singleShotImpactBps,
      bpsSaved: 0,
    };
  }

  let sliceCount = 2;
  let slicedImpactBps = interpolateSlippageBps(ladder, safeOrder / sliceCount);
  while (slicedImpactBps > maxSlippageBps && sliceCount < 20) {
    sliceCount += 1;
    slicedImpactBps = interpolateSlippageBps(ladder, safeOrder / sliceCount);
  }

  return {
    orderSizeUsd: safeOrder,
    maxSlippageBps,
    twapRecommended: true,
    sliceCount,
    sliceUsd: Number((safeOrder / sliceCount).toFixed(2)),
    intervalSec: 60,
    singleShotImpactBps,
    slicedImpactBps,
    bpsSaved: Number(Math.max(0, singleShotImpactBps - slicedImpactBps).toFixed(2)),
  };
}

export function computeMedianWeekdayVolume(bars: OhlcvBar[]): number {
  const weekdayVols = bars
    .filter((b) => b.regime !== "WEEKEND_CLOSED" && b.volumeUsd > 0)
    .map((b) => b.volumeUsd)
    .sort((a, b) => a - b);

  if (weekdayVols.length === 0) return 100_000;
  const mid = Math.floor(weekdayVols.length / 2);
  if (weekdayVols.length % 2 === 0) {
    return (weekdayVols[mid - 1]! + weekdayVols[mid]!) / 2;
  }
  return weekdayVols[mid]!;
}

const REGIME_MULTIPLIER: Record<MarketRegime, number> = {
  US_MARKET_HOURS: 1.0,
  EXTENDED_HOURS: 1.55,
  WEEKEND_CLOSED: 2.65,
};

export function estimateBarSlippageBps(
  bar: OhlcvBar,
  medianWeekdayVolumeUsd: number,
  baseSlippageBps = 18
): number {
  const safeMedian = Math.max(medianWeekdayVolumeUsd, 1);
  const safeVol = Math.max(bar.volumeUsd, safeMedian * 0.08);
  const volumeScale = Math.min(4.5, Math.max(0.65, safeMedian / safeVol));
  const regimeFactor = REGIME_MULTIPLIER[bar.regime];
  return Number((baseSlippageBps * volumeScale * regimeFactor).toFixed(2));
}
