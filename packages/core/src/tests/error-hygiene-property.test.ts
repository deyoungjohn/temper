import test from "node:test";
import assert from "node:assert/strict";
import {
  ALLOWLISTED_XSTOCKS_MINTS,
  DEFAULT_GATE_THRESHOLDS,
  PINE_PRESETS,
  USDC_MINT,
  VERIFIED_XSTOCKS_POOLS,
  computeThresholdsFingerprint,
  evaluatePreFlightGate,
  evaluateRiskFirewall,
  fetchClmmDepthLadder,
  loadFixtureOhlcv,
  sha256Hex,
  signGatePass,
  validateTradingViewPayload,
  verifyGatePass,
  type GatePass,
} from "../index.js";

const FORBIDDEN_UI_PATTERNS: Array<{ name: string; regex: RegExp }> = [
  { name: "GATE_PASS token", regex: /\bGATE_PASS\b/ },
  { name: "UPPER_SNAKE_CASE code enum", regex: /\b[A-Z]{2,}_[A-Z0-9_]{2,}\b/ },
  {
    name: "snake_case backend variable",
    regex: /\b(script_sha256|pool_address|thresholds_fingerprint|basis_bps|gate_pass_id)\b/,
  },
  { name: "JS error/stack trace", regex: /\b(TypeError|ReferenceError|SyntaxError|at\s+\w+\s+\()/ },
  { name: "Raw API route or dial.to", regex: /(\/api\/|dial\.to)/i },
];

function assertCleanHumanCopy(label: string, text: string | undefined): void {
  if (!text) return;
  for (const { name, regex } of FORBIDDEN_UI_PATTERNS) {
    assert.equal(
      regex.test(text),
      false,
      `Code token leaked into user-facing error [${label}] (${name}): ${JSON.stringify(text)}`
    );
  }
}

test("Property-based runtime error hygiene: 100 adversarial Firewall, Gate & Webhook error inputs leak zero code tokens and chain all violations", async () => {
  const pool = VERIFIED_XSTOCKS_POOLS[0]!;
  const source = PINE_PRESETS[1]!.source;
  const scriptSha256 = sha256Hex(source);
  const thresholdsFingerprint = computeThresholdsFingerprint(DEFAULT_GATE_THRESHOLDS);
  const ladder = await fetchClmmDepthLadder(pool.poolAddress, { fetchFn: async () => { throw new Error("offline"); } });
  const nowMs = Date.now();

  const makePass = (
    kind: "valid" | "missing" | "expired" | "tampered_sig" | "edited_sha" | "wrong_pool" | "wrong_thresholds"
  ): GatePass | null => {
    if (kind === "missing") return null;
    const base: Omit<GatePass, "signature"> = {
      id: "gp_prop_test",
      scriptSha256: kind === "edited_sha" ? "0".repeat(64) : scriptSha256,
      poolAddress: kind === "wrong_pool" ? "WrongPool1111111111111111111111111111111111" : pool.poolAddress,
      thresholdsFingerprint: kind === "wrong_thresholds" ? "f".repeat(64) : thresholdsFingerprint,
      issuedAt: new Date(kind === "expired" ? nowMs - 48 * 3600_000 : nowMs - 60_000).toISOString(),
      expiresAt: new Date(kind === "expired" ? nowMs - 24 * 3600_000 : nowMs + 24 * 3600_000).toISOString(),
      status: "ACTIVE",
    };
    return {
      ...base,
      signature: kind === "tampered_sig" ? "a".repeat(64) : signGatePass(base),
    };
  };

  // Deterministic PRNG for reproducible property-based fuzzing
  let seed = 0x5eed1234;
  const nextRand = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 0x100000000;
  };
  const pick = <T,>(arr: readonly T[]): T => arr[Math.floor(nextRand() * arr.length)]!;

  const passKinds = [
    "valid",
    "missing",
    "expired",
    "tampered_sig",
    "edited_sha",
    "wrong_pool",
    "wrong_thresholds",
  ] as const;

  for (let i = 0; i < 100; i++) {
    const passKind = pick(passKinds);
    const badMint = nextRand() < 0.25;
    const dailyLoss = nextRand() < 0.45 ? 250 + Math.floor(nextRand() * 300) : Math.floor(nextRand() * 200);
    const notionalUsd = nextRand() < 0.45 ? 550 + Math.floor(nextRand() * 1500) : 50 + Math.floor(nextRand() * 400);
    const liquidityUsd = nextRand() < 0.45 ? 20_000 + Math.floor(nextRand() * 200_000) : 300_000 + Math.floor(nextRand() * 2_000_000);
    const basisBps = nextRand() < 0.45 ? (nextRand() < 0.5 ? 1 : -1) * (80 + nextRand() * 150) : (nextRand() * 120 - 60);

    const expectedBreaches =
      (passKind !== "valid" ? 1 : 0) +
      (badMint ? 1 : 0) +
      (dailyLoss >= 250 ? 1 : 0) +
      (notionalUsd > 500 ? 1 : 0) +
      (liquidityUsd < 250_000 ? 1 : 0) +
      (Math.abs(basisBps) > 75 ? 1 : 0);

    const gatePass = makePass(passKind);
    const gateCheck = verifyGatePass(gatePass, source, pool.poolAddress, thresholdsFingerprint, nowMs);
    assertCleanHumanCopy(`verifyGatePass[${passKind}]`, gateCheck.reason);

    const decision = evaluateRiskFirewall(
      {
        strategyId: "prop-test",
        poolAddress: pool.poolAddress,
        inputMint: USDC_MINT,
        outputMint: badMint ? "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263" : ALLOWLISTED_XSTOCKS_MINTS.NVDAx!,
        direction: "BUY",
        notionalUsd,
        signalPriceUsd: 135,
        simulatedPriceUsd: 135.1,
        mode: "AUTO",
        source,
        thresholdsFingerprint,
      },
      gatePass,
      {
        poolLiquidityUsd: liquidityUsd,
        basisBps,
        estimatedSlippageBps: 12,
        dailyRealizedLossUsd: dailyLoss,
        nowMs,
      },
      ladder
    );

    if (expectedBreaches === 0) {
      assert.equal(decision.allowed, true);
      assert.equal(decision.violations?.length ?? 0, 0);
    } else {
      assert.equal(decision.allowed, false);
      assert.equal(
        decision.violations?.length,
        expectedBreaches,
        `Iteration ${i}: expected ${expectedBreaches} chained violations, got ${decision.violations?.length}`
      );
      assertCleanHumanCopy(`firewall.detail[${i}]`, decision.detail);
      for (const v of decision.violations ?? []) {
        assertCleanHumanCopy(`firewall.violation[${v.reason}]`, v.detail);
      }
    }
  }

  // Also test expired pass specifically hits GATE_PASS_EXPIRED (not tampered)
  const expiredDecision = evaluateRiskFirewall(
    {
      strategyId: "expired-check",
      poolAddress: pool.poolAddress,
      inputMint: USDC_MINT,
      outputMint: ALLOWLISTED_XSTOCKS_MINTS.NVDAx!,
      direction: "BUY",
      notionalUsd: 250,
      signalPriceUsd: 135,
      simulatedPriceUsd: 135.1,
      mode: "AUTO",
      source,
      thresholdsFingerprint,
    },
    makePass("expired"),
    {
      poolLiquidityUsd: 1_800_000,
      basisBps: 10,
      estimatedSlippageBps: 5,
      dailyRealizedLossUsd: 0,
      nowMs,
    },
    ladder
  );
  assert.equal(expiredDecision.allowed, false);
  assert.equal(expiredDecision.reason, "GATE_PASS_EXPIRED");
  assert.match(expiredDecision.detail ?? "", /expired/i);

  // Test adversarial Preflight Gate & Webhook validation error strings
  const bars = loadFixtureOhlcv(pool.poolAddress);
  const badGate = evaluatePreFlightGate({
    source: '//@version=5\nstrategy("Bad")\nval = request.security(syminfo.tickerid, "D", close)\n',
    bars,
    poolAddress: pool.poolAddress,
    timeframe: "1h",
    poolLiquidityUsd: 100_000,
    basisBps: 140,
  });
  for (const d of badGate.diagnosis) {
    assertCleanHumanCopy("gate.diagnosis", d);
  }

  const badWebhooks = [
    null,
    {},
    { ticker: "NVDAx", action: "invalid", price: -5 },
    { ticker: "NVDAx", action: "buy", price: 100, secret: "wrong" },
  ];
  for (const payload of badWebhooks) {
    const res = validateTradingViewPayload(payload, "real-secret-123");
    if (!res.ok) {
      assertCleanHumanCopy("webhook.error", res.error);
    }
  }
});
