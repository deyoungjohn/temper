import test from "node:test";
import assert from "node:assert/strict";
import { lintPineScript } from "../linter/index.js";
import { PINE_PRESETS, getPinePresetById, runPineBacktest } from "../pine/index.js";
import { loadFixtureOhlcv } from "../market-data/fixtures.js";
import { findVerifiedPool } from "../market-data/registry.js";

test("Static linter detects LOOKAHEAD_BIAS (ERROR) and blocks live gate", () => {
  const flawed = getPinePresetById("lookahead-trap");
  assert.ok(flawed, "lookahead-trap preset must exist");

  const report = lintPineScript(flawed.source);
  assert.equal(report.blocksLiveGate, true);
  assert.equal(report.errorCount, 1);

  const ruleIds = new Set(report.diagnostics.map((d) => d.ruleId));
  assert.ok(ruleIds.has("LOOKAHEAD_BIAS"));
  assert.ok(ruleIds.has("INTRABAR_MISMATCH"));
  assert.ok(ruleIds.has("UNBOUNDED_RISK"));
});

test("Static linter flags REPAINTING_SECURITY when request.security lacks [1] or barstate.isconfirmed", () => {
  const pine = `//@version=5
strategy("Repainting", overlay=true)
htf = request.security(syminfo.tickerid, "D", close, lookahead=barmerge.lookahead_off)
if close > htf
    strategy.entry("L", strategy.long)
    strategy.close("L")
`;
  const report = lintPineScript(pine);
  assert.equal(report.blocksLiveGate, false);
  assert.equal(report.warningCount, 1);
  assert.equal(report.diagnostics[0]?.ruleId, "REPAINTING_SECURITY");
  assert.equal(report.diagnostics[0]?.severity, "WARN");
});

test("Static linter passes clean scripts with [1] offset, stop-loss, and no intrabar mismatch", () => {
  const cleanPine = `//@version=5
strategy("Clean Guarded", overlay=true)
// barmerge.lookahead_on in comment must be ignored
htf = request.security(syminfo.tickerid, "D", close[1], lookahead=barmerge.lookahead_off)
if close > htf
    strategy.entry("L", strategy.long)
    strategy.exit("Stop", from_entry="L", stop=close * 0.95)
`;
  const report = lintPineScript(cleanPine);
  assert.equal(report.blocksLiveGate, false);
  assert.equal(report.errorCount, 0);
  assert.equal(report.warningCount, 0);
});

test("Static linter passes both naive and US-session guarded presets with zero errors", () => {
  for (const id of ["nasdaq-ema-naive", "us-session-guarded", "nvdax-5m-dca-test", "nvdax-5m-sell-test"]) {
    const preset = getPinePresetById(id);
    assert.ok(preset);
    const report = lintPineScript(preset.source);
    assert.equal(report.errorCount, 0, `${id} should have 0 lint errors`);
    assert.equal(report.blocksLiveGate, false);
  }
  assert.equal(PINE_PRESETS.length, 10);
});

test("OpenPineScript executes deterministically on NVDAx 1h fixture candles", () => {
  const pool = findVerifiedPool("NVDAx");
  assert.ok(pool);
  const bars = loadFixtureOhlcv(pool.poolAddress);
  assert.ok(bars && bars.length === 240);

  const candles = bars.map((b) => ({
    time: b.timestampSec,
    open: b.open,
    high: b.high,
    low: b.low,
    close: b.close,
    volume: b.volumeUsd,
  }));

  const naive = getPinePresetById("nasdaq-ema-naive");
  assert.ok(naive);

  const run1 = runPineBacktest(naive.source, candles, {
    symbol: "NVDAx/USDC",
    timeframe: "1h",
  });
  const run2 = runPineBacktest(naive.source, candles, {
    symbol: "NVDAx/USDC",
    timeframe: "1h",
  });

  assert.equal(run1.ok, true);
  assert.equal(run1.barsProcessed, 240);
  assert.equal(run1.compileErrors.length, 0);
  assert.ok(run1.series.length >= 2);
  assert.ok(run1.trades.length >= 1, "Expected at least 1 closed trade on 100 NVDAx bars");
  assert.deepEqual(run1.trades, run2.trades);
  assert.deepEqual(run1.performance, run2.performance);
});

test("OpenPineScript preserves exact prices and non-zero PnL on sub-dollar fractional equity tokens", () => {
  const naive = getPinePresetById("nasdaq-ema-naive");
  assert.ok(naive);
  const baseTs = 1764000000;
  const candles = Array.from({ length: 100 }, (_, i) => {
    const px = 0.000018 * (1 + 0.12 * Math.sin(i * 0.25) + 0.002 * i);
    return {
      time: baseTs + i * 3600,
      open: px * 0.995,
      high: px * 1.015,
      low: px * 0.985,
      close: px,
      volume: 50000,
    };
  });
  const res = runPineBacktest(naive.source, candles, { symbol: "FRACx/USDC", timeframe: "1h" });
  assert.equal(res.ok, true);
  assert.ok(res.trades.length >= 1, "Expected at least 1 closed fractional equity trade");
  assert.ok(res.trades[0]!.entryPrice > 0.00001 && res.trades[0]!.entryPrice < 0.0001);
  assert.ok(res.trades[0]!.exitPrice > 0.00001 && res.trades[0]!.exitPrice < 0.0001);
  assert.notEqual(res.performance?.netProfit, 0, "Sub-dollar fractional equity PnL must not round to 0");
});
