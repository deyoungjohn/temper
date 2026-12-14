import { createHash } from "node:crypto";
import {
  AddressLookupTableAccount,
  Connection,
  Ed25519Program,
  Keypair,
  PublicKey,
  SYSVAR_INSTRUCTIONS_PUBKEY,
  SystemProgram,
  TransactionInstruction,
  TransactionMessage,
  VersionedTransaction,
} from "@solana/web3.js";
import type { JupiterSwapInstructionsResponse, JupiterSerializedInstruction } from "./jupiter.js";
import { buildMemoInstruction, type TemperMemoReceipt } from "./memo.js";

export const DEFAULT_TEMPER_FIREWALL_PROGRAM_ID =
  "CepDtkCzjkvJxqYqU4djbYaUG3auV8gdwjAWeZWSuwL4";

export const USDC_MINT_ADDRESS = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
export const WSOL_MINT_ADDRESS = "So11111111111111111111111111111111111111112";
export const SPL_TOKEN_PROGRAM_ID = new PublicKey(
  "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"
);
export const SPL_TOKEN_2022_PROGRAM_ID = new PublicKey(
  "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb"
);
export const ASSOCIATED_TOKEN_PROGRAM_ID = new PublicKey(
  "ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL"
);
export const JUPITER_V6_PROGRAM_ID = new PublicKey(
  "JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4"
);

export const ATTESTATION_DOMAIN = Buffer.from("TEMPER_ATT_V1::", "utf8");
export const ATTESTATION_MSG_LEN = 135;

export function getFirewallProgramId(override?: string): PublicKey {
  const raw =
    override ??
    process.env.TEMPER_FIREWALL_PROGRAM_ID ??
    process.env.NEXT_PUBLIC_TEMPER_FIREWALL_PROGRAM_ID ??
    DEFAULT_TEMPER_FIREWALL_PROGRAM_ID;
  return new PublicKey(raw);
}

export function anchorDiscriminator(instructionName: string): Buffer {
  return createHash("sha256")
    .update(`global:${instructionName}`)
    .digest()
    .subarray(0, 8);
}

export function derivePolicyPda(
  owner: PublicKey,
  policyId: bigint,
  programId: PublicKey = getFirewallProgramId()
): [PublicKey, number] {
  const idBuf = Buffer.alloc(8);
  idBuf.writeBigUInt64LE(policyId, 0);
  return PublicKey.findProgramAddressSync(
    [Buffer.from("temper_policy", "utf8"), owner.toBuffer(), idBuf],
    programId
  );
}

export function deriveAssociatedTokenAddress(
  owner: PublicKey,
  mint: PublicKey,
  tokenProgramId: PublicKey = SPL_TOKEN_PROGRAM_ID
): PublicKey {
  const [ata] = PublicKey.findProgramAddressSync(
    [owner.toBuffer(), tokenProgramId.toBuffer(), mint.toBuffer()],
    ASSOCIATED_TOKEN_PROGRAM_ID
  );
  return ata;
}

/**
 * Exact 135-byte canonical message verified onchain by `temper_firewall`:
 * domain(15) + policy(32) + input_mint(32) + output_mint(32) + input_usd_e6(8) + output_usd_e6(8) + attested_at(8)
 */
export function buildCoinGeckoAttestationMessage(params: {
  policyPda: PublicKey;
  inputMint: PublicKey;
  outputMint: PublicKey;
  inputUsdPriceE6: bigint;
  outputUsdPriceE6: bigint;
  attestedAtUnix: bigint;
}): Buffer {
  const buf = Buffer.alloc(ATTESTATION_MSG_LEN);
  ATTESTATION_DOMAIN.copy(buf, 0);
  params.policyPda.toBuffer().copy(buf, 15);
  params.inputMint.toBuffer().copy(buf, 47);
  params.outputMint.toBuffer().copy(buf, 79);
  buf.writeBigUInt64LE(params.inputUsdPriceE6, 111);
  buf.writeBigUInt64LE(params.outputUsdPriceE6, 119);
  buf.writeBigInt64LE(params.attestedAtUnix, 127);
  return buf;
}

export function createCoinGeckoAttestationInstruction(params: {
  oracleKeypair: Keypair;
  policyPda: PublicKey;
  inputMint: PublicKey;
  outputMint: PublicKey;
  inputUsdPriceE6: bigint;
  outputUsdPriceE6: bigint;
  attestedAtUnix: bigint;
}): TransactionInstruction {
  const message = buildCoinGeckoAttestationMessage(params);
  return Ed25519Program.createInstructionWithPrivateKey({
    privateKey: params.oracleKeypair.secretKey,
    message,
  });
}

function encodePubkeyVec(keys: PublicKey[]): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32LE(keys.length, 0);
  return Buffer.concat([len, ...keys.map((k) => k.toBuffer())]);
}

function encodeU64(v: bigint): Buffer {
  const b = Buffer.alloc(8);
  b.writeBigUInt64LE(v, 0);
  return b;
}

function encodeI64(v: bigint): Buffer {
  const b = Buffer.alloc(8);
  b.writeBigInt64LE(v, 0);
  return b;
}

function encodeU32(v: number): Buffer {
  const b = Buffer.alloc(4);
  b.writeUInt32LE(v >>> 0, 0);
  return b;
}

function encodeU16(v: number): Buffer {
  const b = Buffer.alloc(2);
  b.writeUInt16LE(v & 0xffff, 0);
  return b;
}

export function sha256HexToBytes(hex: string): Buffer {
  const clean = hex.replace(/^0x/i, "").trim();
  const buf = Buffer.from(clean, "hex");
  if (buf.length !== 32) {
    throw new Error("scriptSha256 must be a 32-byte hex digest.");
  }
  return buf;
}

export function buildInitializePolicyInstruction(params: {
  owner: PublicKey;
  policyId: bigint;
  delegate: PublicKey;
  oracleSigner: PublicKey;
  allowedInputMints: PublicKey[];
  allowedOutputMints: PublicKey[];
  maxOrderUsdE6: bigint;
  dailySpendCapUsdE6: bigint;
  maxBasisBps: number;
  maxAttestationAgeSec: number;
  scriptSha256: Buffer;
  programId?: PublicKey;
}): { instruction: TransactionInstruction; policyPda: PublicKey } {
  const programId = params.programId ?? getFirewallProgramId();
  const [policyPda] = derivePolicyPda(params.owner, params.policyId, programId);

  const data = Buffer.concat([
    anchorDiscriminator("initialize_policy"),
    encodeU64(params.policyId),
    params.delegate.toBuffer(),
    params.oracleSigner.toBuffer(),
    encodePubkeyVec(params.allowedInputMints),
    encodePubkeyVec(params.allowedOutputMints),
    encodeU64(params.maxOrderUsdE6),
    encodeU64(params.dailySpendCapUsdE6),
    encodeU16(params.maxBasisBps),
    encodeU32(params.maxAttestationAgeSec),
    params.scriptSha256,
  ]);

  const instruction = new TransactionInstruction({
    programId,
    keys: [
      { pubkey: params.owner, isSigner: true, isWritable: true },
      { pubkey: policyPda, isSigner: false, isWritable: true },
      { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
    ],
    data,
  });

  return { instruction, policyPda };
}

export function buildRevokePolicyInstruction(params: {
  owner: PublicKey;
  policyPda: PublicKey;
  programId?: PublicKey;
}): TransactionInstruction {
  const programId = params.programId ?? getFirewallProgramId();
  return new TransactionInstruction({
    programId,
    keys: [
      { pubkey: params.owner, isSigner: true, isWritable: true },
      { pubkey: params.policyPda, isSigner: false, isWritable: true },
    ],
    data: anchorDiscriminator("revoke_policy"),
  });
}

export function buildClosePolicyInstruction(params: {
  owner: PublicKey;
  policyPda: PublicKey;
  programId?: PublicKey;
}): TransactionInstruction {
  const programId = params.programId ?? getFirewallProgramId();
  return new TransactionInstruction({
    programId,
    keys: [
      { pubkey: params.owner, isSigner: true, isWritable: true },
      { pubkey: params.policyPda, isSigner: false, isWritable: true },
    ],
    data: anchorDiscriminator("close_policy"),
  });
}

export function buildVerifyAndRecordExecutionInstruction(params: {
  delegate: PublicKey;
  policyPda: PublicKey;
  inputMint: PublicKey;
  outputMint: PublicKey;
  inputAmountBase: bigint;
  inputDecimals: number;
  expectedOutputAmountBase: bigint;
  outputDecimals: number;
  inputUsdPriceE6: bigint;
  outputUsdPriceE6: bigint;
  attestedAtUnix: bigint;
  scriptSha256: Buffer;
  programId?: PublicKey;
}): TransactionInstruction {
  const programId = params.programId ?? getFirewallProgramId();
  const data = Buffer.concat([
    anchorDiscriminator("verify_and_record_execution"),
    params.inputMint.toBuffer(),
    params.outputMint.toBuffer(),
    encodeU64(params.inputAmountBase),
    Buffer.from([params.inputDecimals & 0xff]),
    encodeU64(params.expectedOutputAmountBase),
    Buffer.from([params.outputDecimals & 0xff]),
    encodeU64(params.inputUsdPriceE6),
    encodeU64(params.outputUsdPriceE6),
    encodeI64(params.attestedAtUnix),
    params.scriptSha256,
  ]);

  return new TransactionInstruction({
    programId,
    keys: [
      { pubkey: params.delegate, isSigner: true, isWritable: false },
      { pubkey: params.policyPda, isSigner: false, isWritable: true },
      { pubkey: SYSVAR_INSTRUCTIONS_PUBKEY, isSigner: false, isWritable: false },
    ],
    data,
  });
}

/**
 * F-05 Non-Custodial Guarded Swap CPI instruction builder (`temper_firewall::execute_guarded_swap`).
 * Invokes Jupiter Swap V6 via CPI signed by `policyPda` (the SPL Token delegate) and enforces
 * onchain pre-trade policy checks + post-swap SPL token balance invariants.
 */
export function buildExecuteGuardedSwapInstruction(params: {
  delegate: PublicKey;
  policyPda: PublicKey;
  ownerInputAta: PublicKey;
  ownerOutputAta: PublicKey;
  inputMint: PublicKey;
  outputMint: PublicKey;
  inputAmountBase: bigint;
  inputDecimals: number;
  expectedOutputAmountBase: bigint;
  outputDecimals: number;
  inputUsdPriceE6: bigint;
  outputUsdPriceE6: bigint;
  attestedAtUnix: bigint;
  scriptSha256: Buffer;
  swapInstruction: JupiterSerializedInstruction;
  inputTokenProgramId?: PublicKey;
  outputTokenProgramId?: PublicKey;
  programId?: PublicKey;
}): TransactionInstruction {
  const programId = params.programId ?? getFirewallProgramId();
  const swapData = Buffer.from(params.swapInstruction.data, "base64");
  const swapDataLen = Buffer.alloc(4);
  swapDataLen.writeUInt32LE(swapData.length, 0);

  const data = Buffer.concat([
    anchorDiscriminator("execute_guarded_swap"),
    params.inputMint.toBuffer(),
    params.outputMint.toBuffer(),
    encodeU64(params.inputAmountBase),
    Buffer.from([params.inputDecimals & 0xff]),
    encodeU64(params.expectedOutputAmountBase),
    Buffer.from([params.outputDecimals & 0xff]),
    encodeU64(params.inputUsdPriceE6),
    encodeU64(params.outputUsdPriceE6),
    encodeI64(params.attestedAtUnix),
    params.scriptSha256,
    swapDataLen,
    swapData,
  ]);

  const policyBase58 = params.policyPda.toBase58();
  const policyInputAtaBase58 = deriveAssociatedTokenAddress(
    params.policyPda,
    params.inputMint,
    params.inputTokenProgramId
  ).toBase58();
  const policyOutputAtaBase58 = deriveAssociatedTokenAddress(
    params.policyPda,
    params.outputMint,
    params.outputTokenProgramId
  ).toBase58();
  const remainingAccounts = params.swapInstruction.accounts.map((acc) => {
    const isPolicyInputAta = acc.pubkey === policyInputAtaBase58;
    const isPolicyOutputAta = acc.pubkey === policyOutputAtaBase58;
    return {
      // Rewrite Jupiter's default ATA(policyPda, input/outputMint) to ownerInputAta/ownerOutputAta
      // so Jupiter RouteV2 validates initialized owner token accounts directly without PDA ATAs.
      pubkey: isPolicyInputAta
        ? params.ownerInputAta
        : isPolicyOutputAta
        ? params.ownerOutputAta
        : new PublicKey(acc.pubkey),
      // policyPda signs inside temper_firewall via invoke_signed, so it is non-signer in the outer tx.
      isSigner: acc.pubkey === policyBase58 ? false : acc.isSigner,
      isWritable: isPolicyInputAta || isPolicyOutputAta ? true : acc.isWritable,
    };
  });

  return new TransactionInstruction({
    programId,
    keys: [
      { pubkey: params.delegate, isSigner: true, isWritable: false },
      { pubkey: params.policyPda, isSigner: false, isWritable: true },
      { pubkey: params.ownerInputAta, isSigner: false, isWritable: true },
      { pubkey: params.ownerOutputAta, isSigner: false, isWritable: true },
      { pubkey: new PublicKey(params.swapInstruction.programId), isSigner: false, isWritable: false },
      { pubkey: SYSVAR_INSTRUCTIONS_PUBKEY, isSigner: false, isWritable: false },
      ...remainingAccounts,
    ],
    data,
  });
}

/**
 * SPL Associated Token Account CreateIdempotent (instruction index = 1).
 */
export function buildCreateAtaIdempotentInstruction(params: {
  payer: PublicKey;
  owner: PublicKey;
  mint: PublicKey;
  tokenProgramId?: PublicKey;
}): { instruction: TransactionInstruction; ata: PublicKey } {
  const tokenProgramId = params.tokenProgramId ?? SPL_TOKEN_PROGRAM_ID;
  const ata = deriveAssociatedTokenAddress(params.owner, params.mint, tokenProgramId);
  const instruction = new TransactionInstruction({
    programId: ASSOCIATED_TOKEN_PROGRAM_ID,
    keys: [
      { pubkey: params.payer, isSigner: true, isWritable: true },
      { pubkey: ata, isSigner: false, isWritable: true },
      { pubkey: params.owner, isSigner: false, isWritable: false },
      { pubkey: params.mint, isSigner: false, isWritable: false },
      { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
      { pubkey: tokenProgramId, isSigner: false, isWritable: false },
    ],
    data: Buffer.from([1]), // CreateIdempotent
  });
  return { instruction, ata };
}

/**
 * SPL Token SyncNative (instruction index = 17) to wrap transferred lamports into WSOL.
 */
export function buildSyncNativeInstruction(wsolAta: PublicKey): TransactionInstruction {
  return new TransactionInstruction({
    programId: SPL_TOKEN_PROGRAM_ID,
    keys: [{ pubkey: wsolAta, isSigner: false, isWritable: true }],
    data: Buffer.from([17]),
  });
}

/**
 * SPL Token Approve (instruction index = 4) granting a bounded non-custodial allowance to delegate.
 */
export function buildSplApproveInstruction(params: {
  sourceAta: PublicKey;
  delegate: PublicKey;
  owner: PublicKey;
  amountBaseUnits: bigint;
  tokenProgramId?: PublicKey;
}): TransactionInstruction {
  const data = Buffer.alloc(9);
  data.writeUInt8(4, 0); // Approve
  data.writeBigUInt64LE(params.amountBaseUnits, 1);
  return new TransactionInstruction({
    programId: params.tokenProgramId ?? SPL_TOKEN_PROGRAM_ID,
    keys: [
      { pubkey: params.sourceAta, isSigner: false, isWritable: true },
      { pubkey: params.delegate, isSigner: false, isWritable: false },
      { pubkey: params.owner, isSigner: true, isWritable: false },
    ],
    data,
  });
}

/**
 * Builds a single atomic owner setup VersionedTransaction for two-way BUY + SELL trading:
 * 1. `temper_firewall::initialize_policy` (allowlists [fundingMint, equityMint] in BOTH directions)
 * 2. If fundingAsset === "SOL": CreateIdempotent(WSOL ATA) + SystemProgram.transfer + SyncNative + SPL Approve
 *    If fundingAsset === "USDC": CreateIdempotent(USDC ATA) + SPL Approve
 * 3. CreateIdempotent(equity ATA) + bounded SPL/Token-2022 Approve on equity ATA for automated SELL signals
 */
export function buildOwnerSetupTransaction(params: {
  owner: PublicKey;
  policyId: bigint;
  delegate: PublicKey;
  oracleSigner: PublicKey;
  fundingAsset: "SOL" | "USDC";
  outputMint: PublicKey;
  outputTokenProgramId?: PublicKey;
  maxOrderUsdE6: bigint;
  dailySpendCapUsdE6: bigint;
  maxBasisBps: number;
  maxAttestationAgeSec: number;
  scriptSha256: Buffer;
  allowanceBaseUnits: bigint;
  sellAllowanceBaseUnits?: bigint;
  initialWrapSolLamports?: bigint;
  recentBlockhash: string;
  programId?: PublicKey;
}): {
  transaction: VersionedTransaction;
  policyPda: PublicKey;
  fundingAta: PublicKey;
  equityAta: PublicKey;
} {
  const wsolMint = new PublicKey(WSOL_MINT_ADDRESS);
  const usdcMint = new PublicKey(USDC_MINT_ADDRESS);
  const fundingMint = params.fundingAsset === "SOL" ? wsolMint : usdcMint;

  // MAX_INPUT_MINTS = 2 on-chain, so [fundingMint, outputMint] in both allowlists
  // enables both BUY (funding -> equity) and SELL (equity -> funding) atomically.
  const { instruction: initPolicyIx, policyPda } = buildInitializePolicyInstruction({
    owner: params.owner,
    policyId: params.policyId,
    delegate: params.delegate,
    oracleSigner: params.oracleSigner,
    allowedInputMints: [fundingMint, params.outputMint],
    allowedOutputMints: [params.outputMint, fundingMint],
    maxOrderUsdE6: params.maxOrderUsdE6,
    dailySpendCapUsdE6: params.dailySpendCapUsdE6,
    maxBasisBps: params.maxBasisBps,
    maxAttestationAgeSec: params.maxAttestationAgeSec,
    scriptSha256: params.scriptSha256,
    programId: params.programId,
  });

  const instructions: TransactionInstruction[] = [initPolicyIx];
  const { instruction: createAtaIx, ata: fundingAta } = buildCreateAtaIdempotentInstruction({
    payer: params.owner,
    owner: params.owner,
    mint: fundingMint,
  });
  instructions.push(createAtaIx);

  if (params.fundingAsset === "SOL" && params.initialWrapSolLamports && params.initialWrapSolLamports > 0n) {
    instructions.push(
      SystemProgram.transfer({
        fromPubkey: params.owner,
        toPubkey: fundingAta,
        lamports: Number(params.initialWrapSolLamports),
      }),
      buildSyncNativeInstruction(fundingAta)
    );
  }

  if (params.allowanceBaseUnits > 0n) {
    instructions.push(
      buildSplApproveInstruction({
        sourceAta: fundingAta,
        delegate: policyPda,
        owner: params.owner,
        amountBaseUnits: params.allowanceBaseUnits,
      })
    );
  }

  const outputTokenProgramId = params.outputTokenProgramId ?? SPL_TOKEN_PROGRAM_ID;
  const { instruction: createEquityAtaIx, ata: equityAta } = buildCreateAtaIdempotentInstruction({
    payer: params.owner,
    owner: params.owner,
    mint: params.outputMint,
    tokenProgramId: outputTokenProgramId,
  });
  instructions.push(createEquityAtaIx);

  if (params.sellAllowanceBaseUnits && params.sellAllowanceBaseUnits > 0n) {
    instructions.push(
      buildSplApproveInstruction({
        sourceAta: equityAta,
        delegate: policyPda,
        owner: params.owner,
        amountBaseUnits: params.sellAllowanceBaseUnits,
        tokenProgramId: outputTokenProgramId,
      })
    );
  }

  const msg = new TransactionMessage({
    payerKey: params.owner,
    recentBlockhash: params.recentBlockhash,
    instructions,
  }).compileToV0Message();

  return {
    transaction: new VersionedTransaction(msg),
    policyPda,
    fundingAta,
    equityAta,
  };
}

function deserializeJupIx(ix: JupiterSerializedInstruction): TransactionInstruction {
  return new TransactionInstruction({
    programId: new PublicKey(ix.programId),
    keys: ix.accounts.map((acc) => ({
      pubkey: new PublicKey(acc.pubkey),
      isSigner: acc.isSigner,
      isWritable: acc.isWritable,
    })),
    data: Buffer.from(ix.data, "base64"),
  });
}

/**
 * Builds one atomic VersionedTransaction:
 * [ComputeBudget, Ed25519SigVerify(CoinGecko), temper_firewall::verify_and_record_execution, Jupiter Swap V1, SPL Memo v2]
 */
export async function buildAtomicFirewallSwapTransaction(params: {
  connection: Connection;
  payer: PublicKey;
  ed25519AttestationIx: TransactionInstruction;
  firewallVerifyIx?: TransactionInstruction;
  guardedSwapIx?: TransactionInstruction;
  preSwapSetupInstructions?: TransactionInstruction[];
  swapInstructions: JupiterSwapInstructionsResponse;
  receipt?: TemperMemoReceipt | null;
}): Promise<VersionedTransaction> {
  const instructions: TransactionInstruction[] = [];

  for (const ix of params.swapInstructions.computeBudgetInstructions ?? []) {
    instructions.push(deserializeJupIx(ix));
  }

  // Onchain CoinGecko price attestation BEFORE firewall verification / CPI execution
  instructions.push(params.ed25519AttestationIx);

  const payerBase58 = params.payer.toBase58();
  const hasForeignSigner = (ix: TransactionInstruction) =>
    ix.keys.some((k) => k.isSigner && k.pubkey.toBase58() !== payerBase58);

  for (const ix of params.preSwapSetupInstructions ?? []) {
    instructions.push(ix);
  }

  if (params.guardedSwapIx) {
    // F-05 CPI path: Jupiter built setup/cleanup with userPublicKey=policyPda (a PDA that cannot sign
    // outer transactions). Keep only setup instructions that don't require a non-payer signer.
    for (const rawIx of params.swapInstructions.setupInstructions ?? []) {
      const ix = deserializeJupIx(rawIx);
      if (!hasForeignSigner(ix)) {
        instructions.push(ix);
      }
    }
    instructions.push(params.guardedSwapIx);
    if (params.swapInstructions.cleanupInstruction) {
      const cleanupIx = deserializeJupIx(params.swapInstructions.cleanupInstruction);
      if (!hasForeignSigner(cleanupIx)) {
        instructions.push(cleanupIx);
      }
    }
  } else {
    for (const ix of params.swapInstructions.setupInstructions ?? []) {
      instructions.push(deserializeJupIx(ix));
    }
    if (!params.firewallVerifyIx) {
      throw new Error("Either guardedSwapIx or firewallVerifyIx is required.");
    }
    instructions.push(params.firewallVerifyIx);
    instructions.push(deserializeJupIx(params.swapInstructions.swapInstruction));
    if (params.swapInstructions.cleanupInstruction) {
      instructions.push(deserializeJupIx(params.swapInstructions.cleanupInstruction));
    }
  }

  if (params.receipt) {
    instructions.push(buildMemoInstruction(params.receipt, params.payer));
  }

  const lookupTables: AddressLookupTableAccount[] = [];
  for (const addr of params.swapInstructions.addressLookupTableAddresses ?? []) {
    const res = await params.connection.getAddressLookupTable(new PublicKey(addr));
    if (res.value) lookupTables.push(res.value);
  }

  const { blockhash } = await params.connection.getLatestBlockhash("confirmed");
  const messageV0 = new TransactionMessage({
    payerKey: params.payer,
    recentBlockhash: blockhash,
    instructions,
  }).compileToV0Message(lookupTables);

  return new VersionedTransaction(messageV0);
}
