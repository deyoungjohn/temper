import test from "node:test";
import assert from "node:assert/strict";
import {
  extractPineLeverHints,
  detectPineLeverConflicts,
  getPinePresetById,
} from "../pine/index.js";
import { simulateOneCycle } from "../bots/simulator.js";
import { findVerifiedPool } from "../market-data/registry.js";

test("extractPineLeverHints detects BUY-only, SELL-only, and two-way AUTO scripts plus cadence & risk hints", () => {
  const buyScript = `//@version=5
// @timeframe 5m — runs every 5 mins
strategy("Buy DCA", overlay=true, default_qty_type=strategy.cash, default_qty_value=12)
strategy.risk.max_drawdown(8, strategy.percent_of_equity)
if barstate.isconfirmed
    strategy.entry("Buy", strategy.long)
`;
  const buyHints = extractPineLeverHints(buyScript);
  assert.equal(buyHints.tradeDirection, "BUY");
  assert.equal(buyHints.hasBuySignals, true);
  assert.equal(buyHints.hasSellSignals, false);
  assert.equal(buyHints.timeframeHint, "5m");
  assert.equal(buyHints.frequencySecHint, 300);
  assert.equal(buyHints.orderUsdHint, 12);
  assert.equal(buyHints.maxDrawdownPctHint, 8);

  const sellScript = `//@version=5
strategy("Sell Only", overlay=true)
if barstate.isconfirmed
    strategy.entry("Sell", strategy.short)
`;
  const sellHints = extractPineLeverHints(sellScript);
  assert.equal(sellHints.tradeDirection, "SELL");
  assert.equal(sellHints.hasBuySignals, false);
  assert.equal(sellHints.hasSellSignals, true);

  const twoWay = getPinePresetById("us-session-guarded");
  assert.ok(twoWay);
  const twoWayHints = extractPineLeverHints(twoWay.source);
  assert.equal(twoWayHints.tradeDirection, "AUTO");
  assert.equal(twoWayHints.hasBuySignals, true);
  assert.equal(twoWayHints.hasSellSignals, true);

  const conflicts = detectPineLeverConflicts(buyHints, {
    tradeDirection: "SELL",
    timeframe: "5m",
    frequencySec: 120,
  });
  assert.equal(conflicts.length, 2);
  assert.equal(conflicts[0]?.field, "direction");
  assert.equal(conflicts[1]?.field, "schedule");
});

test("simulateOneCycle produces serpentine cycle nodes for both AUTO (two-way) and SELL-only schedules", async () => {
  const pool = findVerifiedPool("NVDAx");
  assert.ok(pool);
  const preset = getPinePresetById("nasdaq-ema-naive");
  assert.ok(preset);

  const autoSim = await simulateOneCycle({
    poolAddress: pool.poolAddress,
    timeframe: "1h",
    fundingAsset: "SOL",
    tradeDirection: "AUTO",
    frequencySec: null,
    orderUsd: 1,
    dailySpendCapUsd: 4,
    maxBasisBps: 250,
    source: preset.source,
    skipNetworkQuotes: true,
  });
  assert.equal(autoSim.ticker, "NVDAx");
  assert.equal(autoSim.nodes[0]?.kind, "START");
  assert.equal(autoSim.nodes[autoSim.nodes.length - 1]?.kind, "SUMMARY");
  assert.ok(autoSim.nodes.length >= 4);

  const sellSim = await simulateOneCycle({
    poolAddress: pool.poolAddress,
    timeframe: "5m",
    fundingAsset: "SOL",
    tradeDirection: "SELL",
    frequencySec: 120,
    orderUsd: 0.5,
    dailySpendCapUsd: 2,
    maxBasisBps: 250,
    source: preset.source,
    skipNetworkQuotes: true,
  });
  assert.equal(sellSim.scheduleLabel, "Every 2m");
  assert.equal(sellSim.nodes[0]?.kind, "START");
  assert.equal(sellSim.nodes[sellSim.nodes.length - 1]?.kind, "SUMMARY");
  // 1 Start + 4 fills ($0.50 into $2.00 cap) + 1 Summary = 6 nodes
  assert.equal(sellSim.nodes.length, 6);
  assert.equal(sellSim.totalFillsPlanned, 4);
  assert.equal(sellSim.totalSimulatedUsd, 2);
});
