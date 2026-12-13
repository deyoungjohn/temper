import test from "node:test";
import assert from "node:assert/strict";
import {
  CLMM_LADDER_TIERS_USD,
  computeMedianWeekdayVolume,
  estimateBarSlippageBps,
  fetchClmmDepthLadder,
  planAutoTwap,
} from "../clmm/index.js";
import {
  applySessionVolumeFilterDiff,
  evaluatePreFlightGate,
  hasSessionVolumeFilter,
  verifyGatePass,
} from "../gate/index.js";
import { loadFixtureOhlcv } from "../market-data/fixtures.js";
import { findVerifiedPool } from "../market-data/registry.js";
import { getPinePresetById } from "../pine/presets.js";
import { runPineBacktest } from "../pine/runner.js";

test("CLMM Depth Ladder returns 5 tiers and Auto-TWAP slices large orders exceeding maxSlippageBps", async () => {
  const pool = findVerifiedPool("NVDAx");
  assert.ok(pool);

  const ladder = await fetchClmmDepthLadder(pool.poolAddress, { spotPriceUsd: 132 });
  assert.equal(ladder.points.length, CLMM_LADDER_TIERS_USD.length);
  for (let i = 1; i < ladder.points.length; i++) {
    assert.ok(
      ladder.points[i]!.priceImpactBps > ladder.points[i - 1]!.priceImpactBps,
      "Price impact must increase with order size"
    );
  }

  const smallPlan = planAutoTwap(500, ladder, 50);
  assert.equal(smallPlan.twapRecommended, false);
  assert.equal(smallPlan.sliceCount, 1);

  const largePlan = planAutoTwap(50_000, ladder, 50);
  assert.equal(largePlan.twapRecommended, true);
  assert.ok(largePlan.sliceCount > 1);
  assert.ok(largePlan.slicedImpactBps < largePlan.singleShotImpactBps);
  assert.ok(largePlan.bpsSaved > 0);
});

test("Historical regime slippage model penalizes WEEKEND_CLOSED low-volume bars", () => {
  const pool = findVerifiedPool("NVDAx");
  assert.ok(pool);
  const bars = loadFixtureOhlcv(pool.poolAddress);
  const medianVol = computeMedianWeekdayVolume(bars);

  const usBar = bars.find((b) => b.regime === "US_MARKET_HOURS");
  const weekendBar = bars.find((b) => b.regime === "WEEKEND_CLOSED");
  assert.ok(usBar && weekendBar);

  const usSlip = estimateBarSlippageBps(usBar, medianVol);
  const weekendSlip = estimateBarSlippageBps(weekendBar, medianVol);
  assert.ok(weekendSlip > usSlip * 2, "Weekend low-volume slippage should be >2x US Market Hours");
});

test("Pre-Flight Gate: naive EMA FAILS unseen holdout, 3-line diff flips to PASS with same thresholdsFingerprint, and 1-char edit invalidates GATE_PASS", () => {
  const pool = findVerifiedPool("NVDAx");
  assert.ok(pool);
  const bars = loadFixtureOhlcv(pool.poolAddress);
  const naive = getPinePresetById("nasdaq-ema-naive");
  assert.ok(naive);

  const nowMs = Date.UTC(2026, 11, 9, 10, 0, 0);

  // 1. Naive strategy FAILS unseen holdout
  const gate1 = evaluatePreFlightGate({
    source: naive.source,
    bars,
    poolAddress: pool.poolAddress,
    poolLiquidityUsd: pool.snapshotLiquidityUsd,
    basisBps: 18,
    nowMs,
  });

  assert.equal(gate1.passed, false);
  assert.equal(gate1.status, "FAIL");
  assert.equal(gate1.gatePass, null);
  assert.ok(gate1.diagnosis.length >= 1);
  assert.ok(gate1.suggestedPatch, "Should propose 3-line US session + volume filter diff");

  // 2. Apply 3-line diff and re-test against exact same unseen holdout & unchanged thresholds
  const gate2 = evaluatePreFlightGate({
    source: gate1.suggestedPatch.patchedSource,
    bars,
    poolAddress: pool.poolAddress,
    poolLiquidityUsd: pool.snapshotLiquidityUsd,
    basisBps: 18,
    nowMs,
  });

  assert.equal(gate2.thresholdsFingerprint, gate1.thresholdsFingerprint);
  assert.equal(gate2.passed, true);
  assert.equal(gate2.status, "PASS");
  assert.ok(gate2.gatePass, "Passing holdout gate must mint a GATE_PASS");

  // 3. Valid GATE_PASS verifies cleanly
  const validCheck = verifyGatePass(
    gate2.gatePass,
    gate1.suggestedPatch.patchedSource,
    pool.poolAddress,
    gate2.thresholdsFingerprint,
    nowMs + 60_000
  );
  assert.equal(validCheck.valid, true);

  // 4. 1-character edit immediately invalidates GATE_PASS
  const editedSource = gate1.suggestedPatch.patchedSource + " ";
  const tamperedCheck = verifyGatePass(
    gate2.gatePass,
    editedSource,
    pool.poolAddress,
    gate2.thresholdsFingerprint,
    nowMs + 60_000
  );
  assert.equal(tamperedCheck.valid, false);
  assert.match(tamperedCheck.reason ?? "", /SHA-256/i);

  // 5. Expired 24h TTL invalidates GATE_PASS
  const expiredCheck = verifyGatePass(
    gate2.gatePass,
    gate1.suggestedPatch.patchedSource,
    pool.poolAddress,
    gate2.thresholdsFingerprint,
    nowMs + 25 * 60 * 60 * 1000
  );
  assert.equal(expiredCheck.valid, false);
  assert.match(expiredCheck.reason ?? "", /expired/i);
});

test("US Session Guarded preset PASSES 1h holdout and never receives a redundant session-filter patch", () => {
  const pool = findVerifiedPool("NVDAx");
  assert.ok(pool);
  const bars = loadFixtureOhlcv(pool.poolAddress);
  const guarded = getPinePresetById("us-session-guarded");
  assert.ok(guarded);

  assert.equal(hasSessionVolumeFilter(guarded.source), true);
  assert.equal(applySessionVolumeFilterDiff(guarded.source), null);

  const evalFull = evaluatePreFlightGate({
    source: guarded.source,
    bars,
    poolAddress: pool.poolAddress,
    timeframe: "1h",
    poolLiquidityUsd: pool.snapshotLiquidityUsd,
    basisBps: 18,
  });
  assert.equal(evalFull.passed, true);
  assert.ok(evalFull.holdoutMetrics.closedTrades >= 1);
  assert.equal(evalFull.holdoutMetrics.weekendLossSharePct, 0);
  assert.equal(evalFull.holdoutMetrics.closedMarketTradeSharePct, 0);
  assert.equal(evalFull.suggestedPatch, null);

  // Even on a tiny window with 0 closed trades, an already-guarded preset must never get a duplicate filter suggestion
  const evalShort = evaluatePreFlightGate({
    source: guarded.source,
    bars: bars.slice(0, 20),
    poolAddress: pool.poolAddress,
    timeframe: "1h",
    poolLiquidityUsd: pool.snapshotLiquidityUsd,
    basisBps: 18,
  });
  assert.equal(evalShort.passed, false);
  assert.equal(evalShort.suggestedPatch, null);
});

test("applySessionVolumeFilterDiff emits Pine v4 sma() (not ta.sma) and compiles cleanly in OpenPineScript", () => {
  const v4Script = `//@version=4
strategy("V4 EMA Cross", overlay=true)
fast = ema(close, 5)
slow = ema(close, 12)
if crossover(fast, slow) // enter long
    strategy.entry("Long", strategy.long)
if crossunder(fast, slow)
    strategy.close("Long")
`;
  const patch = applySessionVolumeFilterDiff(v4Script);
  assert.ok(patch, "expected patch to be generated for v4 script");
  assert.match(patch.patchedSource, /vol_floor = sma\(volume, 20\) \* 0\.35/);
  assert.doesNotMatch(patch.patchedSource, /ta\.sma\(/);
  // Trailing comment must remain after the injected guard
  assert.match(patch.patchedSource, /and in_us_session and volume > vol_floor \/\/ enter long/);

  const bars = loadFixtureOhlcv(findVerifiedPool("NVDAx")!.poolAddress);
  const candles = bars.map((b) => ({
    time: b.timestampSec,
    open: b.open,
    high: b.high,
    low: b.low,
    close: b.close,
    volume: b.volumeUsd,
  }));
  const res = runPineBacktest(patch.patchedSource, candles, { symbol: "NVDAx/USDC", timeframe: "1h" });
  assert.equal(res.ok, true, `expected ok=true, got compileErrors=${JSON.stringify(res.compileErrors)} runtimeErrors=${JSON.stringify(res.runtimeErrors)}`);
  assert.equal(res.compileErrors.length, 0);
  assert.equal(res.runtimeErrors.length, 0);
});

test("applySessionVolumeFilterDiff guards ALL strategy.entry blocks (long + short) and when= entries", () => {
  const multiEntryV5 = `//@version=5
strategy("Multi Entry Long Short", overlay=true)
fast = ta.ema(close, 5)
slow = ta.ema(close, 12)
longCond = fast > slow or close > open
shortCond = fast < slow
if longCond
    strategy.entry("Long", strategy.long)
if shortCond
    strategy.entry("Short", strategy.short)
`;
  const patch = applySessionVolumeFilterDiff(multiEntryV5);
  assert.ok(patch, "expected patch for multi-entry script");
  // Both long and short entry guards must be patched
  const guardMatches = patch.patchedSource.match(/and in_us_session and volume > vol_floor/g) ?? [];
  assert.equal(guardMatches.length, 2, "both long and short if-blocks must be guarded");
  // `or` condition must be parenthesized before `and`
  assert.match(patch.patchedSource, /if \(longCond\)|if longCond and in_us_session/);

  const bars = loadFixtureOhlcv(findVerifiedPool("NVDAx")!.poolAddress);
  const candles = bars.map((b) => ({
    time: b.timestampSec,
    open: b.open,
    high: b.high,
    low: b.low,
    close: b.close,
    volume: b.volumeUsd,
  }));
  const res = runPineBacktest(patch.patchedSource, candles, { symbol: "NVDAx/USDC", timeframe: "1h" });
  assert.equal(res.ok, true, `expected ok=true on patched multi-entry v5, got compileErrors=${JSON.stringify(res.compileErrors)} runtimeErrors=${JSON.stringify(res.runtimeErrors)}`);
  assert.equal(res.compileErrors.length, 0);
  assert.equal(res.runtimeErrors.length, 0);

  const whenV4 = `//@version=4
strategy("When Entry V4", overlay=true)
longCond = crossover(ema(close, 5), ema(close, 12))
shortCond = crossunder(ema(close, 5), ema(close, 12))
strategy.entry("Long", strategy.long, when = longCond)
strategy.entry("Short", strategy.short, when = shortCond)
`;
  const whenPatch = applySessionVolumeFilterDiff(whenV4);
  assert.ok(whenPatch, "expected patch for when= entry script");
  assert.match(whenPatch.patchedSource, /vol_floor = sma\(volume, 20\) \* 0\.35/);
  const whenGuards = whenPatch.patchedSource.match(/and in_us_session and volume > vol_floor/g) ?? [];
  assert.equal(whenGuards.length, 2, "both when= entries must be guarded");
  const whenRes = runPineBacktest(whenPatch.patchedSource, candles, { symbol: "NVDAx/USDC", timeframe: "1h" });
  assert.equal(whenRes.ok, true, `expected ok=true on patched when= v4, got compileErrors=${JSON.stringify(whenRes.compileErrors)} runtimeErrors=${JSON.stringify(whenRes.runtimeErrors)}`);
  assert.equal(whenRes.compileErrors.length, 0);
  assert.equal(whenRes.runtimeErrors.length, 0);
});
