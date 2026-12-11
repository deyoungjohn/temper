import assert from "node:assert/strict";
import test from "node:test";
import {
  MarketDataClient,
  PINE_PRESETS,
  VERIFIED_XSTOCKS_POOLS,
  createCacheClient,
  evaluatePreFlightGate,
  getPassportById,
  loadFixtureOhlcv,
  mintPassportFromGate,
  recordPassportAnchorSignature,
  validateTradingViewPayload,
  verifyGatePass,
} from "../index.js";

const nvdax = VERIFIED_XSTOCKS_POOLS.find((p) => p.ticker === "NVDAx")!;
const guardedPreset = PINE_PRESETS.find((p) => p.id === "us-session-guarded")!;

test("CRIT-01: signs GATE_PASS with HMAC-SHA256 and rejects forged or tampered passes", () => {
  const bars = loadFixtureOhlcv(nvdax.poolAddress);
  const evalResult = evaluatePreFlightGate({
    source: guardedPreset.source,
    bars,
    poolAddress: nvdax.poolAddress,
    timeframe: "1h",
    poolLiquidityUsd: nvdax.snapshotLiquidityUsd,
    basisBps: 0,
  });

  assert.equal(evalResult.passed, true);
  assert.ok(evalResult.gatePass);
  assert.match(evalResult.gatePass.signature, /^[a-f0-9]{64}$/);

  // Valid pass succeeds
  const valid = verifyGatePass(
    evalResult.gatePass,
    guardedPreset.source,
    nvdax.poolAddress,
    evalResult.thresholdsFingerprint
  );
  assert.equal(valid.valid, true);

  // Forged signature fails
  const forged = verifyGatePass(
    { ...evalResult.gatePass, signature: "0".repeat(64) },
    guardedPreset.source,
    nvdax.poolAddress,
    evalResult.thresholdsFingerprint
  );
  assert.equal(forged.valid, false);
  assert.match(forged.reason ?? "", /signature/i);

  // Tampered expiresAt invalidates signature
  const tampered = verifyGatePass(
    { ...evalResult.gatePass, expiresAt: "2099-01-01T00:00:00.000Z" },
    guardedPreset.source,
    nvdax.poolAddress,
    evalResult.thresholdsFingerprint
  );
  assert.equal(tampered.valid, false);
  assert.match(tampered.reason ?? "", /signature/i);
});

test("CRIT-02: validates TradingView webhook secret in constant time and strips basisBpsOverride on live alerts", () => {
  const basePayload = {
    ticker: "NVDAx",
    action: "buy",
    price: 135.2,
    notionalUsd: 250,
    basisBpsOverride: 140,
  };

  // Wrong secret rejected with unauthorized: true
  const bad = validateTradingViewPayload(
    { ...basePayload, secret: "wrong-secret" },
    "super-secret-token"
  );
  assert.equal(bad.ok, false);
  if (!bad.ok) {
    assert.equal(bad.unauthorized, true);
  }

  // Valid secret accepted, and basisBpsOverride stripped for non-simulated alerts
  const good = validateTradingViewPayload(
    { ...basePayload, secret: "super-secret-token" },
    "super-secret-token"
  );
  assert.equal(good.ok, true);
  if (good.ok) {
    assert.equal(good.payload.basisBpsOverride, undefined);
  }

  // Simulated alert retains basisBpsOverride for isolated UI testing
  const sim = validateTradingViewPayload(
    { ...basePayload, simulated: true },
    "super-secret-token"
  );
  assert.equal(sim.ok, true);
  if (sim.ok) {
    assert.equal(sim.payload.basisBpsOverride, 140);
  }
});

test("HIGH-02: MarketDataClient shares singleton cache across instances and InMemoryTtlCache caps at 1000 entries", async () => {
  let fetchCalls = 0;
  const mockFetch: typeof fetch = async () => {
    fetchCalls += 1;
    return new Response(
      JSON.stringify({
        data: {
          attributes: {
            name: "NVDAx / USDC",
            base_token_price_usd: "135.5",
            reserve_in_usd: "3200000",
            volume_usd: { h24: "450000" },
            price_change_percentage: { h24: "1.2" },
          },
        },
      }),
      { status: 200, headers: { "content-type": "application/json" } }
    );
  };

  const uniquePool = "CacheTestPool1111111111111111111111111111111";
  const clientA = new MarketDataClient({
    apiKey: "test-key",
    baseUrl: "https://example.invalid/api/v3",
    fetchFn: mockFetch,
  });
  const clientB = new MarketDataClient({
    apiKey: "test-key",
    baseUrl: "https://example.invalid/api/v3",
    fetchFn: mockFetch,
  });

  await clientA.getPoolMetadata(uniquePool);
  await clientB.getPoolMetadata(uniquePool);
  assert.equal(fetchCalls, 1);

  // FIFO 1000-entry cap on InMemoryTtlCache
  const memCache = createCacheClient({});
  for (let i = 0; i < 1050; i++) {
    await memCache.set(`k:${i}`, i, 60);
  }
  assert.equal(await memCache.get<number>("k:0"), null);
  assert.equal(await memCache.get<number>("k:1049"), 1049);
});

test("HIGH-01 & LOW-02: seeded passports have rolling signed expiry and anchor signature is immutable once set", async () => {
  const seeded = getPassportById("nvda-us-session-v1");
  assert.ok(seeded);
  assert.ok(seeded.gatePass);
  assert.ok(Date.parse(seeded.gatePass.expiresAt) > Date.now());
  assert.match(seeded.gatePass.signature, /^[a-f0-9]{64}$/);

  const bars = loadFixtureOhlcv(nvdax.poolAddress);
  const evalResult = evaluatePreFlightGate({
    source: guardedPreset.source,
    bars,
    poolAddress: nvdax.poolAddress,
    timeframe: "1h",
    poolLiquidityUsd: nvdax.snapshotLiquidityUsd,
    basisBps: 0,
  });
  const minted = await mintPassportFromGate({
    name: "Immutability Test Strategy",
    timeframe: "1h",
    evaluation: evalResult,
    signalPriceUsd: 135,
    basisBps: 0,
  });

  const sig1 = "5".repeat(88);
  const sig2 = "4".repeat(88);
  const anchored = recordPassportAnchorSignature(minted.id, sig1);
  assert.equal(anchored?.solscanMemoTxSignature, sig1);
  assert.throws(() => recordPassportAnchorSignature(minted.id, sig2), /already anchored/i);
});
