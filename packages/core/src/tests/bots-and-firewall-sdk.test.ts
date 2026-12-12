import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { Keypair, PublicKey } from "@solana/web3.js";
import {
  ATTESTATION_MSG_LEN,
  USDC_MINT_ADDRESS,
  WSOL_MINT_ADDRESS,
  appendBotExecution,
  buildCoinGeckoAttestationMessage,
  buildOwnerSetupTransaction,
  createCoinGeckoAttestationInstruction,
  decryptPineScript,
  derivePolicyPda,
  encryptPineScript,
  getPinePresetById,
  lintPineScript,
  listPublicBots,
  sha256HexToBytes,
  sha256Script,
  updateBotStatus,
  upsertBot,
} from "../index.js";

const NVDAX_MINT = new PublicKey("Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh");
const FAKE_BLOCKHASH = "11111111111111111111111111111111";

test("NVDAx 5m DCA (Live Test) preset passes static linter cleanly and recommends 5m timeframe", () => {
  const preset = getPinePresetById("nvdax-5m-dca-test");
  assert.ok(preset, "nvdax-5m-dca-test preset must exist");
  assert.equal(preset.recommendedTimeframe, "5m");
  const report = lintPineScript(preset.source);
  assert.equal(report.blocksLiveGate, false);
  assert.equal(report.errorCount, 0);
});

test("NVDAx Hourly DCA preset passes static linter cleanly", () => {
  const preset = getPinePresetById("nvdax-hourly-dca");
  assert.ok(preset, "nvdax-hourly-dca preset must exist");
  const report = lintPineScript(preset.source);
  assert.equal(report.blocksLiveGate, false);
});

test("AES-256-GCM bot script encryption roundtrips and isolates per owner wallet", () => {
  const source = '//@version=5\nstrategy("Secret DCA")\n';
  const ownerA = Keypair.generate().publicKey.toBase58();
  const ownerB = Keypair.generate().publicKey.toBase58();

  const env = encryptPineScript(source, ownerA, "unit-test-secret");
  assert.equal(env.algorithm, "aes-256-gcm");
  assert.notEqual(env.ciphertextHex, Buffer.from(source).toString("hex"));

  const decrypted = decryptPineScript(env, ownerA, "unit-test-secret");
  assert.equal(decrypted, source);

  assert.throws(() => decryptPineScript(env, ownerB, "unit-test-secret"));
});

test("buildCoinGeckoAttestationMessage produces exact 135-byte canonical payload", () => {
  const owner = Keypair.generate().publicKey;
  const oracle = Keypair.generate();
  const [policyPda] = derivePolicyPda(owner, 1n);

  const msg = buildCoinGeckoAttestationMessage({
    policyPda,
    inputMint: new PublicKey(WSOL_MINT_ADDRESS),
    outputMint: NVDAX_MINT,
    inputUsdPriceE6: 150_000_000n,
    outputUsdPriceE6: 130_000_000n,
    attestedAtUnix: 1765500000n,
  });
  assert.equal(msg.length, ATTESTATION_MSG_LEN);
  assert.equal(msg.subarray(0, 15).toString("utf8"), "TEMPER_ATT_V1::");

  const edIx = createCoinGeckoAttestationInstruction({
    oracleKeypair: oracle,
    policyPda,
    inputMint: new PublicKey(WSOL_MINT_ADDRESS),
    outputMint: NVDAX_MINT,
    inputUsdPriceE6: 150_000_000n,
    outputUsdPriceE6: 130_000_000n,
    attestedAtUnix: 1765500000n,
  });
  assert.ok(edIx.data.length > ATTESTATION_MSG_LEN);
});

test("buildOwnerSetupTransaction supports both SOL (WSOL wrap + approve) and USDC (approve) atomically", () => {
  const owner = Keypair.generate().publicKey;
  const delegate = Keypair.generate().publicKey;
  const oracle = Keypair.generate().publicKey;
  const sha = sha256HexToBytes(sha256Script("strategy('test')"));

  const solTx = buildOwnerSetupTransaction({
    owner,
    policyId: 1n,
    delegate,
    oracleSigner: oracle,
    fundingAsset: "SOL",
    outputMint: NVDAX_MINT,
    maxOrderUsdE6: 25_000_000n,
    dailySpendCapUsdE6: 100_000_000n,
    maxBasisBps: 75,
    maxAttestationAgeSec: 60,
    scriptSha256: sha,
    allowanceBaseUnits: 500_000_000n,
    initialWrapSolLamports: 500_000_000n,
    recentBlockhash: FAKE_BLOCKHASH,
  });
  // initialize_policy + createAtaIdempotent + SystemProgram.transfer + SyncNative + SPL Approve = 5 ixs
  assert.equal(solTx.transaction.message.compiledInstructions.length, 5);

  const usdcTx = buildOwnerSetupTransaction({
    owner,
    policyId: 2n,
    delegate,
    oracleSigner: oracle,
    fundingAsset: "USDC",
    outputMint: NVDAX_MINT,
    maxOrderUsdE6: 25_000_000n,
    dailySpendCapUsdE6: 100_000_000n,
    maxBasisBps: 75,
    maxAttestationAgeSec: 60,
    scriptSha256: sha,
    allowanceBaseUnits: 100_000_000n,
    recentBlockhash: FAKE_BLOCKHASH,
  });
  // initialize_policy + createAtaIdempotent + SPL Approve = 3 ixs
  assert.equal(usdcTx.transaction.message.compiledInstructions.length, 3);
});

test("BotStore persists encrypted bots, redacts ciphertext in public listings, and tracks executions", () => {
  const tmpFile = path.join(os.tmpdir(), `temper-bots-test-${Date.now()}.json`);
  try {
    const owner = Keypair.generate().publicKey.toBase58();
    const encryptedScript = encryptPineScript("strategy('dca')", owner, "test-secret");
    upsertBot(
      {
        id: "bot_test_1",
        name: "NVDAx Hourly DCA",
        ownerWallet: owner,
        policyId: "1",
        policyPda: derivePolicyPda(new PublicKey(owner), 1n)[0].toBase58(),
        programId: "CepDtkCzjkvJxqYqU4djbYaUG3auV8gdwjAWeZWSuwL4",
        delegatePubkey: Keypair.generate().publicKey.toBase58(),
        oraclePubkey: Keypair.generate().publicKey.toBase58(),
        fundingAsset: "SOL",
        inputMint: WSOL_MINT_ADDRESS,
        outputMint: NVDAX_MINT.toBase58(),
        ticker: "NVDAx",
        poolAddress: "G5h62E1aT5Q3t9z4pL2k9v5X3w8s7d6f5g4h3j2k1m9n",
        timeframe: "1h",
        orderUsd: 10,
        maxOrderUsd: 25,
        dailySpendCapUsd: 50,
        maxBasisBps: 75,
        maxDrawdownPct: 10,
        scriptSha256: sha256Script("strategy('dca')"),
        encryptedScript,
        status: "ACTIVE",
        executionMode: "PAPER",
        setupSignature: null,
        revokeSignature: null,
        lastEvaluatedAt: null,
        lastBarTimeSec: null,
        dailySpentUsd: 0,
        totalExecutions: 0,
        executions: [],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
      tmpFile
    );

    const patched = updateBotStatus(
      "bot_test_1",
      { status: undefined, executionMode: undefined, setupSignature: "sig_test_123" },
      tmpFile
    );
    assert.equal(patched?.status, "ACTIVE");
    assert.equal(patched?.executionMode, "PAPER");
    assert.equal(patched?.setupSignature, "sig_test_123");

    const pub = listPublicBots(tmpFile);
    assert.equal(pub.length, 1);
    assert.equal("encryptedScript" in pub[0]!, false);
    assert.equal(pub[0]!.encryption.atRestEncrypted, true);

    const updated = appendBotExecution(
      "bot_test_1",
      {
        id: "exec_1",
        executedAt: new Date().toISOString(),
        mode: "PAPER",
        status: "SIMULATED",
        fundingAsset: "SOL",
        inputMint: WSOL_MINT_ADDRESS,
        outputMint: NVDAX_MINT.toBase58(),
        ticker: "NVDAx",
        inputAmountUi: 0.066,
        estimatedOutputUi: 0.075,
        orderUsd: 10,
        basisBps: 22,
        signature: null,
        explorerUrl: null,
        reason: "Simulated SOL -> NVDAx DCA tick within ±75 bps basis cap.",
      },
      tmpFile
    );
    assert.equal(updated?.totalExecutions, 1);
    assert.equal(updated?.dailySpentUsd, 10);
  } finally {
    if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile);
  }
});
