import test from "node:test";
import assert from "node:assert/strict";
import {
  ALLOWLISTED_ALL_MINTS,
  ALLOWLISTED_SOLANA_BLUECHIP_MINTS,
  ALLOWLISTED_XSTOCKS_MINTS,
  CURATED_MARKETS_UNIVERSE,
  CURATED_SOLANA_POOLS,
  DEFAULT_GATE_THRESHOLDS,
  PINE_PRESETS,
  USDC_MINT,
  VERIFIED_XSTOCKS_POOLS,
  computeThresholdsFingerprint,
  evaluateRiskFirewall,
  fetchClmmDepthLadder,
  findVerifiedPool,
  sha256Hex,
  signGatePass,
  type GatePass,
  type LiveMarketSnapshot,
  type TradeSignal,
} from "../index.js";

test("CURATED_MARKETS_UNIVERSE expands to Solana blue-chips while preserving VERIFIED_XSTOCKS_POOLS invariants", () => {
  assert.equal(VERIFIED_XSTOCKS_POOLS.length, 10);
  assert.equal(CURATED_SOLANA_POOLS.length, 4);
  assert.equal(CURATED_MARKETS_UNIVERSE.length, 14);

  const solPool = findVerifiedPool("SOL");
  const jupPool = findVerifiedPool("JUP");
  const bonkPool = findVerifiedPool("BONK");
  const wifPool = findVerifiedPool("WIF");
  assert.ok(solPool && solPool.category === "solana");
  assert.ok(jupPool && jupPool.category === "solana");
  assert.ok(bonkPool && bonkPool.category === "solana");
  assert.ok(wifPool && wifPool.category === "solana");
  assert.equal(findVerifiedPool("NVDAx")?.category, "xstocks");
});

test("Risk Firewall allows allowlisted Solana blue-chip mints (JUP) and still blocks unallowlisted mints", async () => {
  const jupPool = findVerifiedPool("JUP")!;
  const script = PINE_PRESETS[1]!.source;
  const scriptSha256 = sha256Hex(script);
  const thresholdsFingerprint = computeThresholdsFingerprint(DEFAULT_GATE_THRESHOLDS);
  const now = Date.now();

  const unsignedPass: Omit<GatePass, "signature"> = {
    id: "gp_jup_test",
    scriptSha256,
    poolAddress: jupPool.poolAddress,
    thresholdsFingerprint,
    issuedAt: new Date(now - 10_000).toISOString(),
    expiresAt: new Date(now + 3_600_000).toISOString(),
    status: "ACTIVE",
  };
  const gatePass: GatePass = {
    ...unsignedPass,
    signature: signGatePass(unsignedPass),
  };

  const ladder = await fetchClmmDepthLadder(jupPool.poolAddress, { spotPriceUsd: 0.85 });

  const market: LiveMarketSnapshot = {
    poolLiquidityUsd: jupPool.snapshotLiquidityUsd,
    basisBps: 12,
    estimatedSlippageBps: 8,
    dailyRealizedLossUsd: 0,
    nowMs: now,
  };

  const validSignal: TradeSignal = {
    strategyId: "strat_jup",
    poolAddress: jupPool.poolAddress,
    inputMint: USDC_MINT,
    outputMint: ALLOWLISTED_ALL_MINTS.JUP!,
    direction: "BUY",
    notionalUsd: 250,
    signalPriceUsd: 0.85,
    simulatedPriceUsd: 0.851,
    mode: "AUTO",
    source: script,
    thresholdsFingerprint,
  };

  const allowed = evaluateRiskFirewall(validSignal, gatePass, market, ladder);
  assert.equal(allowed.allowed, true);
  assert.ok(ALLOWLISTED_SOLANA_BLUECHIP_MINTS.JUP);
  assert.ok(ALLOWLISTED_XSTOCKS_MINTS.NVDAx);

  const blocked = evaluateRiskFirewall(
    {
      ...validSignal,
      outputMint: "FakeUnallowlistedMint11111111111111111111111",
    },
    gatePass,
    market,
    ladder
  );
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.reason, "MINT_NOT_ALLOWLISTED");
});
