import test from "node:test";
import assert from "node:assert/strict";
import {
  MARKET_DATA_CACHE_TTLS,
  MarketDataClient,
  UnsupportedEndpointError,
  VERIFIED_XSTOCKS_POOLS,
  classifyMarketRegime,
  computeBasisBps,
  createCacheClient,
  filterEligibleSolanaPools,
  isOndoToken,
} from "../index.js";

test("verified xStocks registry includes 8 primary pools and zero Ondo *on tickers", () => {
  const primary = VERIFIED_XSTOCKS_POOLS.filter((p) => p.tier === "primary");
  assert.equal(primary.length, 8);
  assert.equal(VERIFIED_XSTOCKS_POOLS.length, 10);
  for (const pool of VERIFIED_XSTOCKS_POOLS) {
    assert.equal(isOndoToken(pool.ticker), false, `unexpected Ondo token: ${pool.ticker}`);
  }
});

test("filterEligibleSolanaPools excludes Ondo *on pools and sorts by liquidity", () => {
  const filtered = filterEligibleSolanaPools([
    {
      poolAddress: "ondo-nvda",
      name: "NVDAon / USDC",
      baseSymbol: "NVDAon",
      quoteSymbol: "USDC",
      dexId: "raydium",
      reserveInUsd: 5_000_000,
      volume24hUsd: 0,
    },
    {
      poolAddress: "ondo-spy",
      name: "SPYon / SPYx",
      baseSymbol: "SPYon",
      quoteSymbol: "SPYx",
      dexId: "raydium",
      reserveInUsd: 12_800,
      volume24hUsd: 107,
    },
    {
      poolAddress: "pool-metax",
      name: "METAx / USDC",
      baseSymbol: "METAx",
      quoteSymbol: "USDC",
      dexId: "raydium-clmm",
      reserveInUsd: 952_000,
      volume24hUsd: 593_000,
    },
    {
      poolAddress: "pool-nvdax",
      name: "NVDAx / USDC",
      baseSymbol: "NVDAx",
      quoteSymbol: "USDC",
      dexId: "raydium-clmm",
      reserveInUsd: 2_310_000,
      volume24hUsd: 3_130_000,
    },
  ]);

  assert.equal(filtered.length, 2);
  assert.equal(filtered[0]?.poolAddress, "pool-nvdax");
  assert.equal(filtered[1]?.poolAddress, "pool-metax");
});

test("computeBasisBps and classifyMarketRegime compute exact basis and UTC regimes", () => {
  const bps = computeBasisBps(128.87, 128.69);
  assert.equal(bps, 13.99);

  // Tuesday Dec 8, 2026 16:00 UTC -> US_MARKET_HOURS
  assert.equal(classifyMarketRegime(Date.UTC(2026, 11, 8, 16, 0, 0) / 1000), "US_MARKET_HOURS");
  // Tuesday Dec 8, 2026 04:00 UTC -> EXTENDED_HOURS
  assert.equal(classifyMarketRegime(Date.UTC(2026, 11, 8, 4, 0, 0) / 1000), "EXTENDED_HOURS");
  // Sunday Dec 6, 2026 16:00 UTC -> WEEKEND_CLOSED
  assert.equal(classifyMarketRegime(Date.UTC(2026, 11, 6, 16, 0, 0) / 1000), "WEEKEND_CLOSED");
  // Daily (1d) bars at 00:00 UTC: weekday -> US_MARKET_HOURS, weekend -> WEEKEND_CLOSED
  assert.equal(classifyMarketRegime(Date.UTC(2026, 11, 8, 0, 0, 0) / 1000, "1d"), "US_MARKET_HOURS");
  assert.equal(classifyMarketRegime(Date.UTC(2026, 11, 6, 0, 0, 0) / 1000, "1d"), "WEEKEND_CLOSED");
});

test("MarketDataClient loads 240 deterministic NVDAx fixture bars when MARKET_DATA_API_KEY is unset", async () => {
  const client = new MarketDataClient({ apiKey: "" });
  assert.equal(client.hasLiveApiKey, false);

  const bars = await client.getPoolOhlcv("49iMatQtoyabsYAQc8GafVq6aeBFVDxSRH44oiatyyw6", "1h");
  assert.equal(bars.length, 240);
  assert.ok(bars.some((b) => b.regime === "WEEKEND_CLOSED"));
  assert.ok(bars.some((b) => b.regime === "US_MARKET_HOURS"));

  const basis = await client.getBasisSnapshot("49iMatQtoyabsYAQc8GafVq6aeBFVDxSRH44oiatyyw6");
  assert.equal(basis.ticker, "NVDAx");
  assert.equal(basis.source, "fixture");
  assert.ok(basis.basisBps > 0);
});

test("MarketDataClient uses cache TTLs and filters Ondo tokens on live search", async () => {
  const recordedTtls: number[] = [];
  const innerCache = createCacheClient({});
  const spyCache = {
    backend: innerCache.backend,
    get: innerCache.get.bind(innerCache),
    del: innerCache.del.bind(innerCache),
    set: async <T>(key: string, value: T, ttlSeconds: number) => {
      recordedTtls.push(ttlSeconds);
      return innerCache.set(key, value, ttlSeconds);
    },
  };

  let fetchCalls = 0;
  const mockFetch: typeof fetch = async (input) => {
    fetchCalls += 1;
    const url = String(input);
    if (url.includes("/onchain/search/pools")) {
      return new Response(
        JSON.stringify({
          data: [
            {
              attributes: { address: "ondo-1", name: "NVDAon / USDC", reserve_in_usd: "500000", volume_usd: { h24: "0" } },
              relationships: { dex: { data: { id: "raydium" } } },
            },
            {
              attributes: {
                address: "49iMatQtoyabsYAQc8GafVq6aeBFVDxSRH44oiatyyw6",
                name: "NVDAx / USDC",
                reserve_in_usd: "2310000",
                volume_usd: { h24: "3130000" },
              },
              relationships: { dex: { data: { id: "raydium-clmm" } } },
            },
          ],
        }),
        { status: 200 }
      );
    }
    if (url.includes("/key")) {
      return new Response(
        JSON.stringify({
          plan: "Analyst",
          monthly_call_credits: 500000,
          current_remaining_monthly_credits: 499500,
          current_total_monthly_calls: 500,
          rate_limit_request_per_minute: 500,
        }),
        { status: 200 }
      );
    }
    throw new Error(`Unexpected URL: ${url}`);
  };

  const client = new MarketDataClient({
    apiKey: "test-key", baseUrl: "https://mock-market-data.local/api/v3",
    cache: spyCache,
    fetchFn: mockFetch,
  });

  const results1 = await client.searchSolanaPools("NVDA");
  const results2 = await client.searchSolanaPools("NVDA");
  assert.equal(results1.length, 1);
  assert.equal(results1[0]?.baseSymbol, "NVDAx");
  assert.equal(results2.length, 1);
  assert.equal(fetchCalls, 1, "second call should hit cache");
  assert.ok(recordedTtls.includes(MARKET_DATA_CACHE_TTLS.poolSearchSec));

  const budget = await client.getCreditBudget();
  assert.equal(budget.source, "market-data-live");
  assert.equal(budget.currentRemainingMonthlyCredits, 499500);
  assert.ok(recordedTtls.includes(MARKET_DATA_CACHE_TTLS.creditKeySec));
});

test("MarketDataClient blocks unsupported /liquidity_events endpoint", async () => {
  const client = new MarketDataClient({ apiKey: "test-key", baseUrl: "https://mock-market-data.local/api/v3" });
  const unsafe = client as unknown as { requestJson: (path: string) => Promise<unknown> };
  await assert.rejects(
    () => unsafe.requestJson("/onchain/networks/solana/pools/abc/liquidity_events"),
    UnsupportedEndpointError
  );
});
