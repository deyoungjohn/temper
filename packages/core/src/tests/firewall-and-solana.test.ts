import test from "node:test";
import assert from "node:assert/strict";
import { Keypair } from "@solana/web3.js";
import { fetchClmmDepthLadder } from "../clmm/depth.js";
import {
  ALLOWLISTED_XSTOCKS_MINTS,
  USDC_MINT,
  evaluateRiskFirewall,
  type LiveMarketSnapshot,
  type TradeSignal,
} from "../firewall/index.js";
import { evaluatePreFlightGate } from "../gate/evaluator.js";
import { loadFixtureOhlcv } from "../market-data/fixtures.js";
import { findVerifiedPool } from "../market-data/registry.js";
import { getPinePresetById } from "../pine/presets.js";
import {
  MAX_SOLANA_MEMO_BYTES,
  SPL_MEMO_PROGRAM_ID,
  buildMemoInstruction,
  createCompactMemoReceipt,
  loadScopedPolicyKeypair,
  parseMemoReceipt,
  serializeMemoReceipt,
} from "../solana/index.js";

test("Risk Firewall allows valid signal and blocks all unsafe/unapproved conditions", async () => {
  const pool = findVerifiedPool("NVDAx");
  assert.ok(pool);
  const bars = loadFixtureOhlcv(pool.poolAddress);
  const guarded = getPinePresetById("us-session-guarded");
  assert.ok(guarded);

  const nowMs = Date.UTC(2026, 11, 9, 16, 0, 0);
  const gate = evaluatePreFlightGate({
    source: guarded.source,
    bars,
    poolAddress: pool.poolAddress,
    poolLiquidityUsd: pool.snapshotLiquidityUsd,
    basisBps: 18,
    nowMs,
  });
  assert.equal(gate.passed, true);
  assert.ok(gate.gatePass);

  const ladder = await fetchClmmDepthLadder(pool.poolAddress, { spotPriceUsd: 132 });

  const baseSignal: TradeSignal = {
    strategyId: "strat-nvdax-1",
    poolAddress: pool.poolAddress,
    inputMint: USDC_MINT,
    outputMint: ALLOWLISTED_XSTOCKS_MINTS.NVDAx!,
    direction: "BUY",
    notionalUsd: 250,
    signalPriceUsd: 132.1,
    simulatedPriceUsd: 132.14,
    mode: "AUTO",
    source: guarded.source,
    thresholdsFingerprint: gate.thresholdsFingerprint,
  };

  const healthyMarket: LiveMarketSnapshot = {
    poolLiquidityUsd: pool.snapshotLiquidityUsd,
    basisBps: 18,
    estimatedSlippageBps: 4.5,
    dailyRealizedLossUsd: 25,
    nowMs: nowMs + 60_000,
  };

  // 1. Valid signal allowed
  const okDecision = evaluateRiskFirewall(
    baseSignal,
    gate.gatePass,
    healthyMarket,
    ladder
  );
  assert.equal(okDecision.allowed, true);
  assert.ok(okDecision.twapPlan);

  // 2. Missing GATE_PASS
  const missingPass = evaluateRiskFirewall(baseSignal, null, healthyMarket, ladder);
  assert.equal(missingPass.allowed, false);
  assert.equal(missingPass.reason, "GATE_PASS_MISSING");
  assert.equal(missingPass.blockedRecord?.savedByFirewall, true);

  // 3. Expired GATE_PASS (>24h)
  const expiredPass = evaluateRiskFirewall(
    baseSignal,
    gate.gatePass,
    { ...healthyMarket, nowMs: nowMs + 25 * 60 * 60 * 1000 },
    ladder
  );
  assert.equal(expiredPass.allowed, false);
  assert.equal(expiredPass.reason, "GATE_PASS_EXPIRED");

  // 4. Script edited after GATE_PASS
  const editedScript = evaluateRiskFirewall(
    { ...baseSignal, source: guarded.source + "\n// edited" },
    gate.gatePass,
    healthyMarket,
    ladder
  );
  assert.equal(editedScript.allowed, false);
  assert.equal(editedScript.reason, "GATE_PASS_SCRIPT_MISMATCH");

  // 5. High basis (+140 bps)
  const highBasis = evaluateRiskFirewall(
    baseSignal,
    gate.gatePass,
    { ...healthyMarket, basisBps: 140 },
    ladder
  );
  assert.equal(highBasis.allowed, false);
  assert.equal(highBasis.reason, "BASIS_SPREAD_BREACH");
  assert.equal(highBasis.blockedRecord?.basisBps, 140);

  // 6. Low liquidity
  const lowLiq = evaluateRiskFirewall(
    baseSignal,
    gate.gatePass,
    { ...healthyMarket, poolLiquidityUsd: 120_000 },
    ladder
  );
  assert.equal(lowLiq.allowed, false);
  assert.equal(lowLiq.reason, "POOL_LIQUIDITY_TOO_LOW");

  // 7. Daily loss kill-switch
  const killSwitch = evaluateRiskFirewall(
    baseSignal,
    gate.gatePass,
    { ...healthyMarket, dailyRealizedLossUsd: 260 },
    ladder
  );
  assert.equal(killSwitch.allowed, false);
  assert.equal(killSwitch.reason, "DAILY_KILL_SWITCH_TRIGGERED");

  // 8. Non-allowlisted mint
  const badMint = evaluateRiskFirewall(
    { ...baseSignal, outputMint: "11111111111111111111111111111111" },
    gate.gatePass,
    healthyMarket,
    ladder
  );
  assert.equal(badMint.allowed, false);
  assert.equal(badMint.reason, "MINT_NOT_ALLOWLISTED");
});

test("Solana Memo receipt serializes under byte limit, parses cleanly, and builds Memo instruction", () => {
  const receipt = createCompactMemoReceipt({
    pool: "49iMatQtoyabsYAQc8GafVq6aeBFVDxSRH44oiatyyw6",
    scriptSha256: "a1b2c3d4e5f678901234567890abcdef",
    gatePassId: "gp_1234567890abcdef",
    thresholdsFingerprint: "99887766554433221100",
    signalPriceUsd: 132.15,
    simPriceUsd: 132.21,
    jupPriceUsd: 132.24,
    dragBps: 6.81,
    basisBps: 18.42,
    mode: "auto",
  });

  const json = serializeMemoReceipt(receipt);
  const bytes = Buffer.byteLength(json, "utf8");
  assert.ok(bytes <= MAX_SOLANA_MEMO_BYTES, `Memo was ${bytes} bytes`);

  const parsed = parseMemoReceipt(json);
  assert.deepEqual(parsed, receipt);

  const payer = Keypair.generate().publicKey;
  const ix = buildMemoInstruction(receipt, payer);
  assert.equal(ix.programId.toBase58(), SPL_MEMO_PROGRAM_ID.toBase58());
  assert.equal(ix.data.toString("utf8"), json);
  assert.equal(ix.keys[0]?.pubkey.toBase58(), payer.toBase58());
});

test("loadScopedPolicyKeypair parses 64-byte JSON array and rejects invalid keys", () => {
  const kp = Keypair.generate();
  const loaded = loadScopedPolicyKeypair(JSON.stringify(Array.from(kp.secretKey)));
  assert.equal(loaded.publicKey.toBase58(), kp.publicKey.toBase58());

  assert.throws(() => loadScopedPolicyKeypair("not-json"), /JSON byte array/);
  assert.throws(() => loadScopedPolicyKeypair("[1,2,3]"), /64-byte/);
});

test("runPineBacktest returns finite 0 metrics (never NaN) when 0 trades close", async () => {
  const { runPineBacktest } = await import("../pine/runner.js");
  const bars = loadFixtureOhlcv("49iMatQtoyabsYAQc8GafVq6aeBFVDxSRH44oiatyyw6").slice(0, 10);
  const candles = bars.map((b) => ({
    time: b.timestampSec,
    open: b.open,
    high: b.high,
    low: b.low,
    close: b.close,
    volume: b.volumeUsd,
  }));
  const noTradeScript = `//@version=5
strategy("No Trades", overlay=true)
if close < 0
    strategy.entry("Long", strategy.long)
`;
  const res = runPineBacktest(noTradeScript, candles);
  assert.equal(res.ok, true);
  assert.equal(res.performance?.closedTrades ?? 0, 0);
  if (res.performance) {
    assert.equal(Number.isFinite(res.performance.winRate), true);
    assert.equal(Number.isFinite(res.performance.profitFactor), true);
    assert.equal(Number.isFinite(res.performance.sharpeRatio), true);
  }
});

test("runPineBacktest exposes live openPosition on entry bar before trade closes", async () => {
  const { runPineBacktest } = await import("../pine/runner.js");
  const { PINE_PRESETS } = await import("../pine/presets.js");
  const bars = loadFixtureOhlcv("49iMatQtoyabsYAQc8GafVq6aeBFVDxSRH44oiatyyw6");
  const guarded = PINE_PRESETS.find((p) => p.id === "us-session-guarded");
  assert.ok(guarded);

  const candles = bars.map((b) => ({
    time: b.timestampSec,
    open: b.open,
    high: b.high,
    low: b.low,
    close: b.close,
    volume: b.volumeUsd,
  }));

  const full = runPineBacktest(guarded.source, candles);
  assert.ok(full.trades.length >= 1);
  const firstEntryTs = full.trades[0]!.entryTime;
  const entryIdx = bars.findIndex((b) => b.timestampSec === firstEntryTs);
  assert.ok(entryIdx > 0);

  const atEntry = runPineBacktest(guarded.source, candles.slice(0, entryIdx + 1));
  assert.equal(atEntry.trades.length, 0);
  assert.ok(atEntry.openPosition, "openPosition must be populated on live entry bar");
  assert.equal(atEntry.openPosition.entryTime, firstEntryTs);
  assert.ok(atEntry.openPosition.size > 0);
});
