import test from "node:test";
import { classifyLiveSwapError, resolveBotSignalFromBacktest } from "../bots/runner.js";
import { buildExecuteGuardedSwapInstruction, buildOwnerSetupTransaction, deriveAssociatedTokenAddress, SPL_TOKEN_2022_PROGRAM_ID } from "../solana/firewall-program.js";
import assert from "node:assert/strict";
import { Keypair, PublicKey } from "@solana/web3.js";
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

test("buildMemoAnchorTransaction and buildBlinkMirrorTransaction produce genuine deserializable Solana VersionedTransactions with SPL Memo v2", async () => {
  const { Keypair, VersionedTransaction } = await import("@solana/web3.js");
  const {
    SPL_MEMO_PROGRAM_ID,
    buildMemoAnchorTransaction,
    buildBlinkMirrorTransaction,
    createCompactMemoReceipt,
    parseMemoReceipt,
  } = await import("../solana/index.js");
  const { recordPassportAnchorSignature, getPassportById } = await import("../shadow/index.js");

  const payer = Keypair.generate().publicKey;
  const receipt = createCompactMemoReceipt({
    pool: "49iMatQtoyabsYAQc8GafVq6aeBFVDxSRH44oiatyyw6",
    scriptSha256: "2be5337b00a6d0482236f8a5e491fdaa3df313007757ad3424392ff957d5c8b1",
    gatePassId: "gp_nvda_us_sessin_v1",
    thresholdsFingerprint: "bfd43a05409befc113f4b79b3282da1dea90da925be210aff3b2f6aa7d900403",
    signalPriceUsd: 133.5,
    simPriceUsd: 133.74,
    jupPriceUsd: 133.74,
    dragBps: 18.0,
    basisBps: 8.5,
    mode: "ask",
  });

  const vtx = buildMemoAnchorTransaction({
    payer,
    receipt,
    recentBlockhash: "11111111111111111111111111111111",
  });
  const b64 = Buffer.from(vtx.serialize()).toString("base64");
  const decoded = VersionedTransaction.deserialize(Buffer.from(b64, "base64"));
  assert.equal(decoded.version, 0);
  const compiledIx = decoded.message.compiledInstructions[0];
  assert.ok(compiledIx);
  const programKey = decoded.message.staticAccountKeys[compiledIx.programIdIndex];
  assert.equal(programKey?.toBase58(), SPL_MEMO_PROGRAM_ID.toBase58());
  const parsedMemo = parseMemoReceipt(Buffer.from(compiledIx.data).toString("utf8"));
  assert.equal(parsedMemo.app, "temper");
  assert.equal(parsedMemo.gate_pass_id, "gp_nvda_us_sessi");

  const blink = await buildBlinkMirrorTransaction({
    account: payer.toBase58(),
    amountUsd: 25,
    receipt,
    mode: "anchor",
    rpcUrl: "http://127.0.0.1:1", // forces offline fallback cleanly
  });
  assert.equal(blink.txKind, "spl-memo-v2-anchor");
  const decodedBlink = VersionedTransaction.deserialize(Buffer.from(blink.transactionBase64, "base64"));
  assert.equal(decodedBlink.version, 0);

  // Record valid signature on seeded passport & reject invalid signature
  const fakeValidSig = "5".repeat(88);
  const updated = recordPassportAnchorSignature("nvda-us-session-v1", fakeValidSig);
  assert.equal(updated?.solscanMemoTxSignature, fakeValidSig);
  assert.equal(getPassportById("nvda-us-session-v1")?.solscanMemoTxSignature, fakeValidSig);
  assert.throws(() => recordPassportAnchorSignature("nvda-us-session-v1", "bad-sig!"));
});

test("buildExecuteGuardedSwapInstruction rewrites policyInputAta and Token-2022 policyOutputAta to owner ATAs", () => {
  const delegate = Keypair.generate().publicKey;
  const owner = Keypair.generate().publicKey;
  const policyPda = Keypair.generate().publicKey;
  const inputMint = new PublicKey("EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v");
  const outputMint = new PublicKey("Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh");
  const token2022 = new PublicKey("TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb");

  const ownerInputAta = deriveAssociatedTokenAddress(owner, inputMint);
  const ownerOutputAta = deriveAssociatedTokenAddress(owner, outputMint, token2022);
  const policyInputAta = deriveAssociatedTokenAddress(policyPda, inputMint);
  const policyOutputAta = deriveAssociatedTokenAddress(policyPda, outputMint, token2022);

  const ix = buildExecuteGuardedSwapInstruction({
    delegate,
    policyPda,
    ownerInputAta,
    ownerOutputAta,
    inputMint,
    outputMint,
    inputAmountBase: 500_000n,
    inputDecimals: 6,
    expectedOutputAmountBase: 389_000n,
    outputDecimals: 8,
    inputUsdPriceE6: 1_000_000n,
    outputUsdPriceE6: 130_000_000n,
    attestedAtUnix: 1700000000n,
    scriptSha256: Buffer.alloc(32, 1),
    outputTokenProgramId: token2022,
    swapInstruction: {
      programId: "JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4",
      data: Buffer.from([1, 2, 3, 4]).toString("base64"),
      accounts: [
        { pubkey: token2022.toBase58(), isSigner: false, isWritable: false },
        { pubkey: policyPda.toBase58(), isSigner: true, isWritable: false },
        { pubkey: policyInputAta.toBase58(), isSigner: false, isWritable: true },
        { pubkey: policyOutputAta.toBase58(), isSigner: false, isWritable: true },
      ],
    },
  });

  // Fixed keys occupy indices 0..5; remainingAccounts start at index 6
  const remaining = ix.keys.slice(6);
  assert.equal(remaining[1].pubkey.toBase58(), policyPda.toBase58());
  assert.equal(remaining[1].isSigner, false);
  assert.equal(remaining[2].pubkey.toBase58(), ownerInputAta.toBase58());
  assert.equal(remaining[2].isWritable, true);
  assert.equal(remaining[3].pubkey.toBase58(), ownerOutputAta.toBase58());
  assert.equal(remaining[3].isWritable, true);
});

test("classifyLiveSwapError cleanly separates 0-SOL fee payer, System 0x1, Jupiter 0x1789, SPL 0x1, and Anchor 0x65", () => {
  const del = "5DvaZcjojibpm4Xbr7ueoCTwJV4NAMwjiaHSMg7B8LCv";
  assert.match(
    classifyLiveSwapError(new Error("Transaction simulation failed: This account may not be used to pay transaction fees."), del),
    /5Dva\.\.\.8LCv.*0 SOL/i
  );
  assert.match(
    classifyLiveSwapError(
      Object.assign(new Error("Simulation failed"), {
        transactionLogs: [
          "Transfer: insufficient lamports 0, need 2074080",
          "Program 11111111111111111111111111111111 failed: custom program error: 0x1",
        ],
      }),
      del
    ),
    /5Dva\.\.\.8LCv.*insufficient SOL/i
  );
  assert.match(
    classifyLiveSwapError(
      Object.assign(new Error("Simulation failed"), {
        transactionLogs: [
          "Program JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4 failed: custom program error: 0x1789",
        ],
      }),
      del
    ),
    /Jupiter swap failed \(0x1789: InvalidTokenAccount\)/
  );
  assert.match(
    classifyLiveSwapError(
      Object.assign(new Error("Simulation failed"), {
        transactionLogs: [
          "Program TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA failed: custom program error: 0x1",
        ],
      }),
      del
    ),
    /Insufficient delegated token balance or allowance/i
  );
  assert.match(
    classifyLiveSwapError(new Error("custom program error: 0x65"), del),
    /needs upgrade to execute_guarded_swap/i
  );
  assert.match(
    classifyLiveSwapError(new Error("Error Code: PolicyNotTokenDelegate. custom program error: 0x1782"), del),
    /newer bot/i
  );
});


test("resolveBotSignalFromBacktest resolves BUY, SELL (short & long exit), and NONE accurately", () => {
  const now = 1_760_000_000;
  // Open long -> BUY
  assert.equal(
    resolveBotSignalFromBacktest(
      { openPosition: { size: 1, avgPrice: 130, entryTime: now - 300 }, trades: [] },
      now,
      "5m",
      false
    ),
    "BUY"
  );
  // Open short -> SELL
  assert.equal(
    resolveBotSignalFromBacktest(
      { openPosition: { size: -1, avgPrice: 130, entryTime: now - 300 }, trades: [] },
      now,
      "5m",
      false
    ),
    "SELL"
  );
  // Closed long on latest bar -> SELL
  assert.equal(
    resolveBotSignalFromBacktest(
      {
        openPosition: null,
        trades: [
          {
            id: "t1",
            direction: "long",
            entryTime: now - 1800,
            entryPrice: 128,
            exitTime: now - 60,
            exitPrice: 132,
            qty: 1,
            pnl: 4,
          },
        ],
      },
      now,
      "5m",
      false
    ),
    "SELL"
  );
  // Stale closed trade -> NONE (or BUY when forced)
  assert.equal(
    resolveBotSignalFromBacktest(
      {
        openPosition: null,
        trades: [
          {
            id: "t2",
            direction: "long",
            entryTime: now - 7200,
            entryPrice: 128,
            exitTime: now - 3600,
            exitPrice: 132,
            qty: 1,
            pnl: 4,
          },
        ],
      },
      now,
      "5m",
      false
    ),
    "NONE"
  );
  assert.equal(
    resolveBotSignalFromBacktest({ openPosition: null, trades: [] }, now, "5m", true),
    "BUY"
  );
});

test("classifyLiveSwapError decodes Anchor temper_firewall custom error codes", () => {
  const err0x1783 = {
    message: "Transaction simulation failed: Error processing Instruction 2: custom program error: 0x1783",
    transactionLogs: [
      "Program CepDtkCzjkvJxqYqU4djbYaUG3auV8gdwjAWeZWSuwL4 invoke [1]",
      "Program CepDtkCzjkvJxqYqU4djbYaUG3auV8gdwjAWeZWSuwL4 failed: custom program error: 0x1783",
    ],
  };
  assert.match(classifyLiveSwapError(err0x1783), /slipped below minimum threshold/i);

  const err0x177b = {
    message: "Simulation failed",
    transactionLogs: [
      "Program CepDtkCzjkvJxqYqU4djbYaUG3auV8gdwjAWeZWSuwL4 failed: custom program error: 0x177b",
    ],
  };
  assert.match(classifyLiveSwapError(err0x177b), /basis spread cap/i);

  const err0x1772 = {
    message: "Simulation failed",
    transactionLogs: [
      "Program CepDtkCzjkvJxqYqU4djbYaUG3auV8gdwjAWeZWSuwL4 failed: custom program error: 0x1772",
    ],
  };
  assert.match(classifyLiveSwapError(err0x1772), /two-way BUY & SELL/i);
});

test("buildOwnerSetupTransaction configures two-way BUY + SELL allowlists and equity ATA delegation", () => {
  const owner = Keypair.generate().publicKey;
  const delegate = Keypair.generate().publicKey;
  const oracle = Keypair.generate().publicKey;
  const equityMint = new PublicKey(ALLOWLISTED_XSTOCKS_MINTS.NVDAx!);

  const built = buildOwnerSetupTransaction({
    owner,
    policyId: 42n,
    delegate,
    oracleSigner: oracle,
    fundingAsset: "USDC",
    outputMint: equityMint,
    outputTokenProgramId: SPL_TOKEN_2022_PROGRAM_ID,
    maxOrderUsdE6: 1_000_000n,
    dailySpendCapUsdE6: 5_000_000n,
    maxBasisBps: 75,
    maxAttestationAgeSec: 60,
    scriptSha256: Buffer.alloc(32, 7),
    allowanceBaseUnits: 5_000_000n,
    sellAllowanceBaseUnits: 50_000_000n,
    recentBlockhash: "11111111111111111111111111111111",
  });

  assert.ok(built.equityAta);
  // 5 instructions: initPolicy + createFundingAta + approveFunding + createEquityAta + approveEquity
  assert.equal(built.transaction.message.compiledInstructions.length, 5);
});
