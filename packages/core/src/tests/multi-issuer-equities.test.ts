import test from "node:test";
import assert from "node:assert/strict";
import {
  ALLOWLISTED_ALL_MINTS,
  ALLOWLISTED_BACKPACK_MINTS,
  ALLOWLISTED_EXTENDED_EQUITY_MINTS,
  CURATED_BACKPACK_POOLS,
  CURATED_EQUITY_POOLS,
  resolveEquityMintForTicker,
  CURATED_PRESTOCKS_POOLS,
  DEFAULT_GATE_THRESHOLDS,
  EXTENDED_XSTOCKS_POOLS,
  PINE_PRESETS,
  USDC_MINT,
  VERIFIED_XSTOCKS_POOLS,
  computeThresholdsFingerprint,
  buildSolanaActionMetadata,
  evaluatePreFlightGate,
  evaluateRiskFirewall,
  loadFixtureOhlcv,
  mintPassportFromGate,
  fetchClmmDepthLadder,
  findVerifiedPool,
  sha256Hex,
  signGatePass,
  type GatePass,
  type LiveMarketSnapshot,
  type TradeSignal,
} from "../index.js";

test("CURATED_EQUITY_POOLS covers Top 15 xStocks + Top 15 Backpack + PreStocks with zero non-equity tokens", () => {
  assert.equal(VERIFIED_XSTOCKS_POOLS.length, 10);
  assert.equal(EXTENDED_XSTOCKS_POOLS.length, 5);
  assert.equal(CURATED_BACKPACK_POOLS.length, 15);
  assert.equal(CURATED_PRESTOCKS_POOLS.length, 11);
  assert.equal(CURATED_EQUITY_POOLS.length, 41);

  const tickers = new Set(CURATED_EQUITY_POOLS.map((p) => p.ticker.toUpperCase()));
  for (const forbidden of ["BONK", "JUP", "WIF", "SOL"]) {
    assert.equal(tickers.has(forbidden), false, `Non-equity token ${forbidden} must not be in CURATED_EQUITY_POOLS`);
  }

  assert.equal(findVerifiedPool("NVDAx")?.issuer, "xStocks");
  assert.equal(findVerifiedPool("MSFTx")?.issuer, "xStocks");
  assert.equal(findVerifiedPool("MU")?.issuer, "Backpack");
  assert.equal(findVerifiedPool("SPCX")?.issuer, "Backpack");
  assert.equal(findVerifiedPool("OPENAI")?.issuer, "PreStocks");
  assert.equal(findVerifiedPool("ANTHROPIC")?.issuer, "PreStocks");
});

test("Risk Firewall allows multi-issuer tokenized equities (Backpack & PreStocks) and blocks non-equity mints", async () => {
  const spcxPool = findVerifiedPool("SPCX")!;
  const script = PINE_PRESETS[1]!.source;
  const scriptSha256 = sha256Hex(script);
  const thresholdsFingerprint = computeThresholdsFingerprint(DEFAULT_GATE_THRESHOLDS);
  const now = Date.now();

  const unsignedPass: Omit<GatePass, "signature"> = {
    id: "gp_spcx_test",
    scriptSha256,
    poolAddress: spcxPool.poolAddress,
    thresholdsFingerprint,
    issuedAt: new Date(now - 10_000).toISOString(),
    expiresAt: new Date(now + 3_600_000).toISOString(),
    status: "ACTIVE",
  };
  const gatePass: GatePass = {
    ...unsignedPass,
    signature: signGatePass(unsignedPass),
  };

  const ladder = await fetchClmmDepthLadder(spcxPool.poolAddress, { spotPriceUsd: 420 });

  const market: LiveMarketSnapshot = {
    poolLiquidityUsd: spcxPool.snapshotLiquidityUsd,
    basisBps: 14,
    estimatedSlippageBps: 9,
    dailyRealizedLossUsd: 0,
    nowMs: now,
  };

  const validSignal: TradeSignal = {
    strategyId: "strat_spcx",
    poolAddress: spcxPool.poolAddress,
    inputMint: USDC_MINT,
    outputMint: ALLOWLISTED_ALL_MINTS.SPCX!,
    direction: "BUY",
    notionalUsd: 250,
    signalPriceUsd: 420,
    simulatedPriceUsd: 420.2,
    mode: "AUTO",
    source: script,
    thresholdsFingerprint,
  };

  const allowed = evaluateRiskFirewall(validSignal, gatePass, market, ladder);
  assert.equal(allowed.allowed, true);
  assert.ok(ALLOWLISTED_BACKPACK_MINTS.SPCX);
  assert.ok(ALLOWLISTED_BACKPACK_MINTS.MU);
  assert.ok(ALLOWLISTED_EXTENDED_EQUITY_MINTS.OPENAI);
  assert.ok(ALLOWLISTED_EXTENDED_EQUITY_MINTS.MSFTx);

  const blocked = evaluateRiskFirewall(
    {
      ...validSignal,
      outputMint: "FakeNonEquityMint11111111111111111111111111",
    },
    gatePass,
    market,
    ladder
  );
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.reason, "MINT_NOT_ALLOWLISTED");
});

test("mintPassportFromGate preserves Backpack/PreStocks pools and Blink metadata uses /icon.svg", async () => {
  const spcxPool = findVerifiedPool("SPCX")!;
  const bars = loadFixtureOhlcv("49iMatQtoyabsYAQc8GafVq6aeBFVDxSRH44oiatyyw6");
  const guarded = PINE_PRESETS.find((p) => p.id === "us-session-guarded")!;

  const evaluation = evaluatePreFlightGate({
    source: guarded.source,
    bars,
    poolAddress: spcxPool.poolAddress,
    timeframe: "1h",
    poolLiquidityUsd: spcxPool.snapshotLiquidityUsd,
    basisBps: 12,
  });
  assert.equal(evaluation.passed, true);

  const passport = await mintPassportFromGate({
    name: "SPCX Guarded Test",
    timeframe: "1h",
    evaluation,
    signalPriceUsd: 420,
    basisBps: 12,
  });
  assert.equal(passport.ticker, "SPCX");
  assert.equal(passport.poolAddress, spcxPool.poolAddress);

  const meta = buildSolanaActionMetadata(passport, "https://temper.incepture.dev");
  assert.equal(meta.icon, "https://temper.incepture.dev/icon.svg");
});

test("Every pool in CURATED_EQUITY_POOLS has a valid Solana Base58 poolAddress and verified equity mint", () => {
  const base58Re = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
  for (const pool of CURATED_EQUITY_POOLS) {
    assert.match(
      pool.poolAddress,
      base58Re,
      `Pool ${pool.ticker} has non-Base58 poolAddress: ${pool.poolAddress}`
    );
    const mint = resolveEquityMintForTicker(pool.ticker);
    assert.ok(mint && base58Re.test(mint), `Pool ${pool.ticker} is missing a valid equity mint`);
  }
});
