import { ALLOWLISTED_ALL_MINTS } from "../firewall/index.js";

/**
 * Official Pyth Network Hermes US Equity Price Feed IDs (Equity.US.<SYMBOL>/USD).
 * Used as the institutional TradFi reference price for live cross-venue basis_bps.
 */
const PYTH_EQUITY_FEED_IDS: Readonly<Record<string, string>> = {
  NVDA: "0xb1073854ed24cbc755dc527418f52b7d271f6cc967bbf8d8129112b18860a593",
  TSLA: "0x16dad506d7db8da01c87581c87ca897a012a153557d4d578c3b9c9e1bc0632f1",
  QQQ: "0x9695e2b96ea7b3859da9ed25b7a46a920a776e2fdae19a7bcfdf2b219230452d",
  SPY: "0x19e09bb805456ada3979a7d1cbb4b6d63babc3a0f8e8a9509f68afa5c4c11cd5",
  META: "0x78a3e3b8e676a8f73c439f5d749737034b139bbbe899ba5775216fba596607fe",
  COIN: "0xfee33f2a978bf32dd6b662b65ba8083c6773b494f8401194ec1870c640860245",
  AMZN: "0xb5d0e0fa58a1f8b81498ae670ce93c872d14434b72c364885d4fa1b257cbb07a",
  AAPL: "0x49f6b65cb1de6b10eaf75e7c03ca029c306d0357e91b5311b175084a5ad55688",
};

import { getCacheClient, type CacheClient } from "../cache/redis.js";
import { classifyMarketRegime, computeBasisBps } from "./basis.js";
import {
  loadFixtureBasis,
  loadFixtureOhlcv,
  loadFixturePoolMetadata,
  loadFixtureTrades,
} from "./fixtures.js";
import { CURATED_MARKETS_UNIVERSE, filterEligibleSolanaPools, findVerifiedPool } from "./registry.js";
import type {
  BasisSnapshot,
  CreditBudgetStatus,
  OhlcvBar,
  OhlcvTimeframe,
  PoolMetadata,
  PoolSearchResult,
  PoolTrade,
} from "./types.js";

const OUTBOUND_FETCH_TIMEOUT_MS = 8_000;

export class UnsupportedEndpointError extends Error {
  constructor(endpoint: string) {
    super(
      `Blocked Market Data endpoint "${endpoint}": /liquidity_events is unsupported on Raydium CLMM and Orca (returns HTTP 400).`
    );
    this.name = "UnsupportedEndpointError";
  }
}

export const MARKET_DATA_CACHE_TTLS = {
  ohlcvSec: 60,
  poolMetaSec: 30,
  basisSec: 30,
  tradesSec: 60,
  poolSearchSec: 900, // 15 minutes
  creditKeySec: 600, // 10 minutes
} as const;

const DEFAULT_PRO_BASE_URL = "https://pro-api.coingecko.com/api/v3";

export interface MarketDataClientOptions {
  apiKey?: string;
  apiHeaderName?: string;
  baseUrl?: string;
  cache?: CacheClient;
  fetchFn?: typeof fetch;
}

function assertServerOnly(): void {
  if (typeof (globalThis as { window?: unknown }).window !== "undefined") {
    throw new Error("MarketDataClient is strictly server-only and must never run in the browser.");
  }
}

function assertSupportedEndpoint(pathOrUrl: string): void {
  if (pathOrUrl.includes("/liquidity_events")) {
    throw new UnsupportedEndpointError(pathOrUrl);
  }
}

const TIMEFRAME_MAP: Record<OhlcvTimeframe, { endpoint: string; aggregate: number }> = {
  "5m": { endpoint: "minute", aggregate: 5 },
  "15m": { endpoint: "minute", aggregate: 15 },
  "1h": { endpoint: "hour", aggregate: 1 },
  "1d": { endpoint: "day", aggregate: 1 },
};

export class MarketDataClient {
  private readonly apiKey: string | undefined;
  private readonly apiHeaderName: string;
  private readonly baseUrl: string;
  private readonly cache: CacheClient;
  private readonly fetchFn: typeof fetch;

  constructor(options: MarketDataClientOptions = {}) {
    assertServerOnly();
    this.apiKey = (options.apiKey ?? process.env.MARKET_DATA_API_KEY ?? process.env.CG_PRO_API_KEY)?.trim() || undefined;
    this.apiHeaderName = (options.apiHeaderName ?? process.env.MARKET_DATA_API_HEADER)?.trim() || "x-cg-pro-api-key";
    this.baseUrl = (options.baseUrl ?? process.env.MARKET_DATA_API_BASE_URL ?? DEFAULT_PRO_BASE_URL).replace(/\/+$/, "");
    this.cache = options.cache ?? getCacheClient();
    this.fetchFn = options.fetchFn ?? fetch;
  }

  get hasLiveApiKey(): boolean {
    return Boolean(this.apiKey && this.baseUrl);
  }

  private async requestJson<T>(path: string): Promise<T> {
    assertServerOnly();
    assertSupportedEndpoint(path);
    if (!this.apiKey || !this.baseUrl) {
      throw new Error("MARKET_DATA_API_KEY or MARKET_DATA_API_BASE_URL is not configured");
    }

    const url = `${this.baseUrl}${path.startsWith("/") ? path : `/${path}`}`;
    const res = await this.fetchFn(url, {
      redirect: "error",
      headers: {
        accept: "application/json",
        [this.apiHeaderName]: this.apiKey,
      },
      signal: AbortSignal.timeout(OUTBOUND_FETCH_TIMEOUT_MS),
    });
    if (!res.ok) {
      throw new Error(`Market Data API HTTP ${res.status} for ${path}`);
    }
    return (await res.json()) as T;
  }

  async getPoolOhlcv(poolAddress: string, timeframe: OhlcvTimeframe = "1h"): Promise<OhlcvBar[]> {
    const cacheKey = `md:ohlcv:${poolAddress}:${timeframe}`;
    const cached = await this.cache.get<OhlcvBar[]>(cacheKey);
    if (cached) return cached;

    if (!this.apiKey) {
      const fixture = loadFixtureOhlcv(poolAddress);
      await this.cache.set(cacheKey, fixture, MARKET_DATA_CACHE_TTLS.ohlcvSec);
      return fixture;
    }

    const tf = TIMEFRAME_MAP[timeframe];
    const data = await this.requestJson<{
      data?: { attributes?: { ohlcv_list?: [number, number, number, number, number, number][] } };
    }>(
      `/onchain/networks/solana/pools/${encodeURIComponent(poolAddress)}/ohlcv/${tf.endpoint}?aggregate=${tf.aggregate}&limit=1000&currency=usd&token=base&include_empty_intervals=true`
    );

    const list = data.data?.attributes?.ohlcv_list ?? [];
    const byTs = new Map<number, OhlcvBar>();
    for (const [timestampSec, open, high, low, close, volumeUsd] of list) {
      if (!Number.isFinite(timestampSec) || !Number.isFinite(close) || close <= 0) continue;
      byTs.set(timestampSec, {
        timestampSec,
        open: Number.isFinite(open) && open > 0 ? open : close,
        high: Number.isFinite(high) && high > 0 ? high : close,
        low: Number.isFinite(low) && low > 0 ? low : close,
        close,
        volumeUsd: Number.isFinite(volumeUsd) && volumeUsd >= 0 ? volumeUsd : 0,
        regime: classifyMarketRegime(timestampSec, timeframe),
      });
    }
    const bars: OhlcvBar[] = Array.from(byTs.values()).sort((a, b) => a.timestampSec - b.timestampSec);

    await this.cache.set(cacheKey, bars, MARKET_DATA_CACHE_TTLS.ohlcvSec);
    return bars;
  }

  async getPoolMetadata(poolAddress: string): Promise<PoolMetadata> {
    const cacheKey = `md:pool:${poolAddress}`;
    const cached = await this.cache.get<PoolMetadata>(cacheKey);
    if (cached) return cached;

    if (!this.apiKey) {
      const fixture = loadFixturePoolMetadata(poolAddress);
      await this.cache.set(cacheKey, fixture, MARKET_DATA_CACHE_TTLS.poolMetaSec);
      return fixture;
    }

    const data = await this.requestJson<{
      data?: {
        id?: string;
        attributes?: {
          name?: string;
          base_token_price_usd?: string;
          reserve_in_usd?: string;
          volume_usd?: { h24?: string };
          price_change_percentage?: { h24?: string };
        };
        relationships?: { dex?: { data?: { id?: string } } };
      };
    }>(`/onchain/networks/solana/pools/${encodeURIComponent(poolAddress)}`);

    const attrs = data.data?.attributes;
    const name = attrs?.name ?? findVerifiedPool(poolAddress)?.pairLabel ?? poolAddress;
    const [baseSymbol = "UNKNOWN", quoteSymbol = "USDC"] = name.split("/").map((s) => s.trim());

    const meta: PoolMetadata = {
      poolAddress,
      name,
      baseSymbol,
      quoteSymbol,
      dexId: data.data?.relationships?.dex?.data?.id ?? "raydium-clmm",
      baseTokenPriceUsd: Number(attrs?.base_token_price_usd ?? 0),
      reserveInUsd: Number(attrs?.reserve_in_usd ?? 0),
      volume24hUsd: Number(attrs?.volume_usd?.h24 ?? 0),
      priceChange24hPct: Number(attrs?.price_change_percentage?.h24 ?? 0),
      source: "market-data-live",
      fetchedAtIso: new Date().toISOString(),
    };

    await this.cache.set(cacheKey, meta, MARKET_DATA_CACHE_TTLS.poolMetaSec);
    return meta;
  }

  async getPoolTrades(poolAddress: string): Promise<PoolTrade[]> {
    const cacheKey = `md:trades:${poolAddress}`;
    const cached = await this.cache.get<PoolTrade[]>(cacheKey);
    if (cached) return cached;

    if (!this.apiKey) {
      const fixture = loadFixtureTrades(poolAddress);
      await this.cache.set(cacheKey, fixture, MARKET_DATA_CACHE_TTLS.tradesSec);
      return fixture;
    }

    const data = await this.requestJson<{
      data?: Array<{
        attributes?: {
          tx_hash?: string;
          block_timestamp?: string;
          kind?: string;
          volume_in_usd?: string;
          price_from_in_usd?: string;
        };
      }>;
    }>(`/onchain/networks/solana/pools/${encodeURIComponent(poolAddress)}/trades`);

    const trades: PoolTrade[] = (data.data ?? []).map((item) => ({
      txHash: item.attributes?.tx_hash ?? "",
      timestampSec: item.attributes?.block_timestamp
        ? Math.floor(Date.parse(item.attributes.block_timestamp) / 1000)
        : Math.floor(Date.now() / 1000),
      side: item.attributes?.kind === "sell" ? "sell" : "buy",
      volumeUsd: Number(item.attributes?.volume_in_usd ?? 0),
      priceUsd: Number(item.attributes?.price_from_in_usd ?? 0),
    }));

    await this.cache.set(cacheKey, trades, MARKET_DATA_CACHE_TTLS.tradesSec);
    return trades;
  }

  async getBasisSnapshot(poolAddress: string, globalCoinId?: string): Promise<BasisSnapshot> {
    const cacheKey = `md:basis:${poolAddress}:${globalCoinId ?? "default"}`;
    const cached = await this.cache.get<BasisSnapshot>(cacheKey);
    if (cached) return cached;

    if (!this.apiKey) {
      const fixture = loadFixtureBasis(poolAddress);
      await this.cache.set(cacheKey, fixture, MARKET_DATA_CACHE_TTLS.basisSec);
      return fixture;
    }

    const meta = await this.getPoolMetadata(poolAddress);
    const verified = findVerifiedPool(poolAddress);
    const refSymbol = (globalCoinId ?? verified?.globalRefSymbol ?? "").toUpperCase();
    const pythFeedId = PYTH_EQUITY_FEED_IDS[refSymbol];

    let globalRefPriceUsd = meta.baseTokenPriceUsd;
    let resolvedRef = false;

    // 1. Primary: Official Pyth Hermes US Equity Oracle Feed (TradFi reference price)
    if (pythFeedId) {
      try {
        const pythRes = await this.fetchFn(
          `https://hermes.pyth.network/v2/updates/price/latest?ids[]=${encodeURIComponent(pythFeedId)}`,
          {
            headers: { accept: "application/json" },
            signal: AbortSignal.timeout(OUTBOUND_FETCH_TIMEOUT_MS),
          }
        );
        if (pythRes.ok) {
          const pythJson = (await pythRes.json()) as {
            parsed?: Array<{ price?: { price?: string; expo?: number } }>;
          };
          const rawPrice = pythJson.parsed?.[0]?.price;
          if (rawPrice?.price !== undefined && typeof rawPrice.expo === "number") {
            const usd = Number(rawPrice.price) * Math.pow(10, rawPrice.expo);
            const ratio = meta.baseTokenPriceUsd > 0 ? usd / meta.baseTokenPriceUsd : 0;
            if (Number.isFinite(usd) && usd > 0 && ratio >= 0.5 && ratio <= 2.0) {
              globalRefPriceUsd = Number(usd.toFixed(4));
              resolvedRef = true;
            }
          }
        }
      } catch {
        // Fall through to CoinGecko cross-venue Solana token price
      }
    }

    // 2. Fallback: CoinGecko cross-venue aggregated Solana token price by verified mint
    if (!resolvedRef && verified) {
      const mint = ALLOWLISTED_ALL_MINTS[verified.ticker];
      if (mint) {
        try {
          const spot = await this.requestJson<Record<string, { usd?: number }>>(
            `/simple/token_price/solana?contract_addresses=${encodeURIComponent(mint)}&vs_currencies=usd`
          );
          const usd = spot[mint]?.usd ?? spot[mint.toLowerCase()]?.usd;
          const ratio =
            meta.baseTokenPriceUsd > 0 && typeof usd === "number" ? usd / meta.baseTokenPriceUsd : 0;
          if (typeof usd === "number" && usd > 0 && ratio >= 0.5 && ratio <= 2.0) {
            globalRefPriceUsd = Number(usd.toFixed(4));
          }
        } catch {
          // Keep pool mid-price if both reference feeds are temporarily unavailable
        }
      }
    }

    const timestampSec = Math.floor(Date.now() / 1000);
    const snapshot: BasisSnapshot = {
      poolAddress,
      ticker: verified?.ticker ?? meta.baseSymbol,
      solanaPoolPriceUsd: meta.baseTokenPriceUsd,
      globalRefPriceUsd,
      basisBps: computeBasisBps(meta.baseTokenPriceUsd, globalRefPriceUsd),
      regime: classifyMarketRegime(timestampSec),
      timestampSec,
      source: "market-data-live",
    };

    await this.cache.set(cacheKey, snapshot, MARKET_DATA_CACHE_TTLS.basisSec);
    return snapshot;
  }

  async searchSolanaPools(query: string): Promise<PoolSearchResult[]> {
    const cacheKey = `md:search:${query.trim().toLowerCase()}`;
    const cached = await this.cache.get<PoolSearchResult[]>(cacheKey);
    if (cached) return cached;

    if (!this.apiKey) {
      const q = query.trim().toLowerCase();
      const matched = CURATED_MARKETS_UNIVERSE.filter(
        (p) => p.ticker.toLowerCase().includes(q) || p.pairLabel.toLowerCase().includes(q)
      ).map((p) => ({
        poolAddress: p.poolAddress,
        name: p.pairLabel,
        baseSymbol: p.ticker,
        quoteSymbol: p.quoteSymbol,
        dexId: "raydium-clmm",
        reserveInUsd: p.snapshotLiquidityUsd,
        volume24hUsd: p.snapshotVolume24hUsd,
      }));
      const filtered = filterEligibleSolanaPools(matched);
      await this.cache.set(cacheKey, filtered, MARKET_DATA_CACHE_TTLS.poolSearchSec);
      return filtered;
    }

    const data = await this.requestJson<{
      data?: Array<{
        attributes?: {
          address?: string;
          name?: string;
          reserve_in_usd?: string;
          volume_usd?: { h24?: string };
        };
        relationships?: { dex?: { data?: { id?: string } } };
      }>;
    }>(`/onchain/search/pools?query=${encodeURIComponent(query)}&network=solana`);

    const rawPools: PoolSearchResult[] = (data.data ?? []).map((item) => {
      const name = item.attributes?.name ?? "";
      const [baseSymbol = "", quoteSymbol = ""] = name.split("/").map((s) => s.trim());
      return {
        poolAddress: item.attributes?.address ?? "",
        name,
        baseSymbol,
        quoteSymbol,
        dexId: item.relationships?.dex?.data?.id ?? "",
        reserveInUsd: Number(item.attributes?.reserve_in_usd ?? 0),
        volume24hUsd: Number(item.attributes?.volume_usd?.h24 ?? 0),
      };
    });

    const filtered = filterEligibleSolanaPools(rawPools);
    await this.cache.set(cacheKey, filtered, MARKET_DATA_CACHE_TTLS.poolSearchSec);
    return filtered;
  }

  async getCreditBudget(): Promise<CreditBudgetStatus> {
    const cacheKey = "md:key:budget";
    const cached = await this.cache.get<CreditBudgetStatus>(cacheKey);
    if (cached) return cached;

    if (!this.apiKey) {
      const fallback: CreditBudgetStatus = {
        plan: "Analyst Plan (Fixture Mode)",
        monthlyCallCredits: 500_000,
        currentRemainingMonthlyCredits: 500_000,
        currentTotalMonthlyCalls: 0,
        rateLimitRpm: 500,
        source: "fixture-fallback",
        polledAtIso: new Date().toISOString(),
      };
      await this.cache.set(cacheKey, fallback, MARKET_DATA_CACHE_TTLS.creditKeySec);
      return fallback;
    }

    const data = await this.requestJson<{
      plan?: string;
      monthly_call_credits?: number;
      current_remaining_monthly_credits?: number;
      current_total_monthly_calls?: number;
      rate_limit_request_per_minute?: number;
    }>("/key");

    const rawPlan = data.plan?.trim();
    const monthlyCredits = data.monthly_call_credits ?? 500_000;
    const normalizedPlan =
      !rawPlan || rawPlan.toLowerCase() === "other"
        ? monthlyCredits >= 500_000
          ? "Analyst"
          : "Pro API"
        : rawPlan;

    const status: CreditBudgetStatus = {
      plan: normalizedPlan,
      monthlyCallCredits: monthlyCredits,
      currentRemainingMonthlyCredits: data.current_remaining_monthly_credits ?? 500_000,
      currentTotalMonthlyCalls: data.current_total_monthly_calls ?? 0,
      rateLimitRpm: data.rate_limit_request_per_minute ?? 500,
      source: "market-data-live",
      polledAtIso: new Date().toISOString(),
    };

    await this.cache.set(cacheKey, status, MARKET_DATA_CACHE_TTLS.creditKeySec);
    return status;
  }
}
