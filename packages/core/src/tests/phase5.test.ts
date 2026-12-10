import test from "node:test";
import assert from "node:assert/strict";
import {
  computeShadowRealityCheck,
  buildTradingViewAlertTemplate,
  validateTradingViewPayload,
  listPassports,
  getPassportById,
  buildSolanaActionMetadata,
} from "../shadow/index.js";

test("Shadow Mode 3-Way Reality Check computes exact bps divergence and calibration hints", () => {
  const calibrated = computeShadowRealityCheck({
    ticker: "NVDAx",
    side: "buy",
    requestedQty: 2,
    executedQty: 2,
    pineBarClosePx: 100,
    simulatedClmmFillPx: 100.15, // +15 bps
    actualJupiterFillPx: 100.2, // +20 bps -> diff +5 bps
    simulatedStatus: "FILLED",
    actualStatus: "FILLED",
    basisBps: 9.5,
  });
  assert.equal(calibrated.simVsSignalBps, 15);
  assert.equal(calibrated.jupVsSignalBps, 20);
  assert.equal(calibrated.avgPriceDiffBps, 5);
  assert.equal(calibrated.statusMatch, true);
  assert.equal(calibrated.hints[0]?.code, "WELL_CALIBRATED");

  const highDrag = computeShadowRealityCheck({
    ticker: "NVDAx",
    side: "buy",
    requestedQty: 10,
    executedQty: 9,
    pineBarClosePx: 100,
    simulatedClmmFillPx: 100.1, // +10 bps
    actualJupiterFillPx: 100.55, // +55 bps -> diff +45 bps (>30 bps)
    simulatedStatus: "FILLED",
    actualStatus: "FILLED",
    basisBps: 42,
  });
  assert.equal(highDrag.avgPriceDiffBps, 45);
  assert.equal(highDrag.executedQtyDiffPct, -10);
  assert.ok(highDrag.hints.some((h) => h.code === "ENABLE_AUTO_TWAP"));
  assert.ok(highDrag.hints.some((h) => h.code === "QTY_PARTIAL_FILL"));
});

test("TradingView webhook validation enforces secret on external alerts and permits simulated auditor tests", () => {
  const rejected = validateTradingViewPayload(
    { ticker: "NVDAx", action: "buy", price: 133.5 },
    "top-secret-token"
  );
  assert.equal(rejected.ok, false);

  const acceptedExternal = validateTradingViewPayload(
    { ticker: "NVDAx", action: "buy", price: 133.5, secret: "top-secret-token" },
    "top-secret-token"
  );
  assert.equal(acceptedExternal.ok, true);

  const acceptedSimulated = validateTradingViewPayload(
    { ticker: "NVDAx", action: "sell", price: 134.1, simulated: true, basisBpsOverride: 140 },
    "top-secret-token"
  );
  assert.equal(acceptedSimulated.ok, true);
  if (acceptedSimulated.ok) {
    assert.equal(acceptedSimulated.payload.basisBpsOverride, 140);
  }

  const tpl = buildTradingViewAlertTemplate({
    ticker: "NVDAx",
    poolAddress: "49iMatQtoyabsYAQc8GafVq6aeBFVDxSRH44oiatyyw6",
    timeframe: "15m",
    strategyName: "US Session Guarded",
    scriptSha256: "2be5337b00a6d0482236f8a5e491fdaa3df313007757ad3424392ff957d5c8b1",
    includeSecretPlaceholder: true,
  });
  assert.ok(tpl.includes("{{strategy.order.action}}"));
  assert.ok(tpl.includes("{{close}}"));
});

test("Strategy Passports and Solana Actions / Blinks metadata adhere to spec", () => {
  const all = listPassports();
  assert.ok(all.length >= 2);
  const nvda = getPassportById("nvda-us-session-v1");
  assert.ok(nvda);
  assert.equal(nvda.gateStatus, "PASS");

  const action = buildSolanaActionMetadata(nvda, "https://temper.incepture.dev");
  assert.equal(action.type, "action");
  assert.equal(action.links.actions.length, 4);
  assert.ok(action.links.actions[0]!.href.includes("/api/actions/mirror/nvda-us-session-v1"));
});
