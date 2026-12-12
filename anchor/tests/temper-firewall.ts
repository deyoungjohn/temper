import * as anchor from "@coral-xyz/anchor";
import { Program } from "@coral-xyz/anchor";
import {
  Ed25519Program,
  Keypair,
  PublicKey,
  SYSVAR_INSTRUCTIONS_PUBKEY,
  SystemProgram,
  Transaction,
} from "@solana/web3.js";
import assert from "node:assert/strict";

const ATTESTATION_DOMAIN = Buffer.from("TEMPER_ATT_V1::", "utf8");
const USDC_MINT = new PublicKey("EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v");
const WSOL_MINT = new PublicKey("So11111111111111111111111111111111111111112");
const NVDAX_MINT = new PublicKey("Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh");
const UNLISTED_MINT = new PublicKey("DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263"); // BONK (must be blocked)

function buildAttestationMessage(params: {
  policy: PublicKey;
  inputMint: PublicKey;
  outputMint: PublicKey;
  inputUsdPriceE6: bigint;
  outputUsdPriceE6: bigint;
  attestedAtUnix: bigint;
}): Buffer {
  const buf = Buffer.alloc(135);
  ATTESTATION_DOMAIN.copy(buf, 0);
  params.policy.toBuffer().copy(buf, 15);
  params.inputMint.toBuffer().copy(buf, 47);
  params.outputMint.toBuffer().copy(buf, 79);
  buf.writeBigUInt64LE(params.inputUsdPriceE6, 111);
  buf.writeBigUInt64LE(params.outputUsdPriceE6, 119);
  buf.writeBigInt64LE(params.attestedAtUnix, 127);
  return buf;
}

describe("temper_firewall (SOL & USDC -> tokenized equity)", () => {
  const provider = anchor.AnchorProvider.env();
  anchor.setProvider(provider);

  const program = anchor.workspace.TemperFirewall as Program;
  const owner = provider.wallet as anchor.Wallet;
  const delegate = Keypair.generate();
  const oracleSigner = Keypair.generate();
  const policyId = new anchor.BN(1);
  const scriptSha = Array.from(Buffer.alloc(32, 0xab));

  const [policyPda] = PublicKey.findProgramAddressSync(
    [
      Buffer.from("temper_policy"),
      owner.publicKey.toBuffer(),
      policyId.toArrayLike(Buffer, "le", 8),
    ],
    program.programId
  );

  it("initializes Policy PDA allowing both USDC and SOL (WSOL) -> NVDAx", async () => {
    await program.methods
      .initializePolicy(
        policyId,
        delegate.publicKey,
        oracleSigner.publicKey,
        [USDC_MINT, WSOL_MINT],
        [NVDAX_MINT],
        new anchor.BN(25_000_000), // $25 max per order
        new anchor.BN(50_000_000), // $50 daily spend cap
        75, // ±75 bps basis spread cap
        60, // 60s max attestation age
        scriptSha
      )
      .accounts({
        owner: owner.publicKey,
        policy: policyPda,
        systemProgram: SystemProgram.programId,
      })
      .rpc();

    const account = await program.account.policyAccount.fetch(policyPda);
    assert.equal(account.owner.toBase58(), owner.publicKey.toBase58());
    assert.equal(account.delegate.toBase58(), delegate.publicKey.toBase58());
    assert.equal(account.allowedInputMints.length, 2);
    assert.equal(account.maxBasisBps, 75);
    assert.equal(account.paused, false);
  });

  it("approves USDC -> NVDAx within ±75 bps CoinGecko attestation", async () => {
    const now = BigInt(Math.floor(Date.now() / 1000));
    const inputUsdPriceE6 = 1_000_000n; // $1.00 USDC
    const outputUsdPriceE6 = 130_000_000n; // $130.00 NVDA reference
    // $13.00 USDC -> 0.0998 NVDAx (8 decimals => 9_980_000) => ~$130.26 (~20 bps basis)
    const msg = buildAttestationMessage({
      policy: policyPda,
      inputMint: USDC_MINT,
      outputMint: NVDAX_MINT,
      inputUsdPriceE6,
      outputUsdPriceE6,
      attestedAtUnix: now,
    });

    const ed25519Ix = Ed25519Program.createInstructionWithPrivateKey({
      privateKey: oracleSigner.secretKey,
      message: msg,
    });

    const guardIx = await program.methods
      .verifyAndRecordExecution(
        USDC_MINT,
        NVDAX_MINT,
        new anchor.BN(13_000_000), // 13 USDC
        6,
        new anchor.BN(9_980_000), // 0.0998 NVDAx
        8,
        new anchor.BN(inputUsdPriceE6.toString()),
        new anchor.BN(outputUsdPriceE6.toString()),
        new anchor.BN(now.toString()),
        scriptSha
      )
      .accounts({
        delegate: delegate.publicKey,
        policy: policyPda,
        instructionsSysvar: SYSVAR_INSTRUCTIONS_PUBKEY,
      })
      .instruction();

    const tx = new Transaction().add(ed25519Ix, guardIx);
    await provider.sendAndConfirm(tx, [delegate]);

    const account = await program.account.policyAccount.fetch(policyPda);
    assert.equal(account.dailySpentUsdE6.toNumber(), 13_000_000);
    assert.equal(account.totalExecutions.toNumber(), 1);
  });

  it("approves SOL (WSOL) -> NVDAx converting SOL lamports via CoinGecko SOL/USD attestation", async () => {
    const now = BigInt(Math.floor(Date.now() / 1000));
    const solUsdPriceE6 = 150_000_000n; // $150.00 SOL
    const nvdaUsdPriceE6 = 130_000_000n; // $130.00 NVDA
    // 0.1 SOL (100_000_000 lamports) = $15.00 USD -> 0.1151 NVDAx (11_510_000 base units) => ~$130.32 (~25 bps)
    const msg = buildAttestationMessage({
      policy: policyPda,
      inputMint: WSOL_MINT,
      outputMint: NVDAX_MINT,
      inputUsdPriceE6: solUsdPriceE6,
      outputUsdPriceE6: nvdaUsdPriceE6,
      attestedAtUnix: now,
    });

    const ed25519Ix = Ed25519Program.createInstructionWithPrivateKey({
      privateKey: oracleSigner.secretKey,
      message: msg,
    });

    const guardIx = await program.methods
      .verifyAndRecordExecution(
        WSOL_MINT,
        NVDAX_MINT,
        new anchor.BN(100_000_000), // 0.1 WSOL
        9,
        new anchor.BN(11_510_000), // 0.1151 NVDAx
        8,
        new anchor.BN(solUsdPriceE6.toString()),
        new anchor.BN(nvdaUsdPriceE6.toString()),
        new anchor.BN(now.toString()),
        scriptSha
      )
      .accounts({
        delegate: delegate.publicKey,
        policy: policyPda,
        instructionsSysvar: SYSVAR_INSTRUCTIONS_PUBKEY,
      })
      .instruction();

    const tx = new Transaction().add(ed25519Ix, guardIx);
    await provider.sendAndConfirm(tx, [delegate]);

    const account = await program.account.policyAccount.fetch(policyPda);
    assert.equal(account.dailySpentUsdE6.toNumber(), 28_000_000); // $13 + $15 = $28
    assert.equal(account.totalExecutions.toNumber(), 2);
  });

  it("reverts atomically on +150 bps basis spread breach", async () => {
    const now = BigInt(Math.floor(Date.now() / 1000));
    const msg = buildAttestationMessage({
      policy: policyPda,
      inputMint: USDC_MINT,
      outputMint: NVDAX_MINT,
      inputUsdPriceE6: 1_000_000n,
      outputUsdPriceE6: 130_000_000n,
      attestedAtUnix: now,
    });

    const ed25519Ix = Ed25519Program.createInstructionWithPrivateKey({
      privateKey: oracleSigner.secretKey,
      message: msg,
    });

    // $13.00 USDC -> only 0.0980 NVDAx => ~$132.65 (+204 bps > 75 bps cap)
    const guardIx = await program.methods
      .verifyAndRecordExecution(
        USDC_MINT,
        NVDAX_MINT,
        new anchor.BN(13_000_000),
        6,
        new anchor.BN(9_800_000),
        8,
        new anchor.BN(1_000_000),
        new anchor.BN(130_000_000),
        new anchor.BN(now.toString()),
        scriptSha
      )
      .accounts({
        delegate: delegate.publicKey,
        policy: policyPda,
        instructionsSysvar: SYSVAR_INSTRUCTIONS_PUBKEY,
      })
      .instruction();

    await assert.rejects(async () => {
      await provider.sendAndConfirm(new Transaction().add(ed25519Ix, guardIx), [delegate]);
    }, /BasisSpreadExceeded/);
  });

  it("reverts atomically on non-equity / unlisted mint", async () => {
    const now = BigInt(Math.floor(Date.now() / 1000));
    const msg = buildAttestationMessage({
      policy: policyPda,
      inputMint: USDC_MINT,
      outputMint: UNLISTED_MINT,
      inputUsdPriceE6: 1_000_000n,
      outputUsdPriceE6: 100n,
      attestedAtUnix: now,
    });

    const ed25519Ix = Ed25519Program.createInstructionWithPrivateKey({
      privateKey: oracleSigner.secretKey,
      message: msg,
    });

    const guardIx = await program.methods
      .verifyAndRecordExecution(
        USDC_MINT,
        UNLISTED_MINT,
        new anchor.BN(5_000_000),
        6,
        new anchor.BN(50_000_000),
        5,
        new anchor.BN(1_000_000),
        new anchor.BN(100),
        new anchor.BN(now.toString()),
        scriptSha
      )
      .accounts({
        delegate: delegate.publicKey,
        policy: policyPda,
        instructionsSysvar: SYSVAR_INSTRUCTIONS_PUBKEY,
      })
      .instruction();

    await assert.rejects(async () => {
      await provider.sendAndConfirm(new Transaction().add(ed25519Ix, guardIx), [delegate]);
    }, /OutputMintNotAllowlisted/);
  });

  it("supports 1-click owner revoke and rent-reclaiming close", async () => {
    await program.methods
      .revokePolicy()
      .accounts({
        owner: owner.publicKey,
        policy: policyPda,
      })
      .rpc();

    const revoked = await program.account.policyAccount.fetch(policyPda);
    assert.equal(revoked.paused, true);
    assert.equal(revoked.dailySpendCapUsdE6.toNumber(), 0);

    await program.methods
      .closePolicy()
      .accounts({
        owner: owner.publicKey,
        policy: policyPda,
      })
      .rpc();

    const info = await provider.connection.getAccountInfo(policyPda);
    assert.equal(info, null);
  });
});
