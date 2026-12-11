import { Connection, PublicKey, TransactionInstruction } from "@solana/web3.js";
import { z } from "zod";

export const SPL_MEMO_PROGRAM_ID = new PublicKey(
  "MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr"
);

// Conservative UTF-8 byte ceiling for Memo v2 inside a single versioned swap tx
export const MAX_SOLANA_MEMO_BYTES = 566;

export const TemperMemoReceiptSchema = z.object({
  app: z.literal("temper"),
  v: z.literal(1),
  pool: z.string().min(4).max(64),
  script_sha256: z.string().min(6).max(64),
  gate_pass_id: z.string().min(4).max(64),
  thresholds_fp: z.string().min(6).max(64),
  signal_px: z.number().finite(),
  sim_px: z.number().finite(),
  jup_px: z.number().finite(),
  drag_bps: z.number().finite(),
  basis_bps: z.number().finite(),
  mode: z.enum(["auto", "ask"]),
});

export type TemperMemoReceipt = z.infer<typeof TemperMemoReceiptSchema>;

export function createCompactMemoReceipt(input: {
  pool: string;
  scriptSha256: string;
  gatePassId: string;
  thresholdsFingerprint: string;
  signalPriceUsd: number;
  simPriceUsd: number;
  jupPriceUsd: number;
  dragBps: number;
  basisBps: number;
  mode: "auto" | "ask";
}): TemperMemoReceipt {
  return TemperMemoReceiptSchema.parse({
    app: "temper",
    v: 1,
    pool: input.pool.slice(0, 12),
    script_sha256: input.scriptSha256.slice(0, 12),
    gate_pass_id: input.gatePassId.slice(0, 16),
    thresholds_fp: input.thresholdsFingerprint.slice(0, 12),
    signal_px: Number(input.signalPriceUsd.toFixed(4)),
    sim_px: Number(input.simPriceUsd.toFixed(4)),
    jup_px: Number(input.jupPriceUsd.toFixed(4)),
    drag_bps: Number(input.dragBps.toFixed(2)),
    basis_bps: Number(input.basisBps.toFixed(2)),
    mode: input.mode,
  });
}

export function serializeMemoReceipt(receipt: TemperMemoReceipt): string {
  const validated = TemperMemoReceiptSchema.parse(receipt);
  const json = JSON.stringify(validated);
  const byteLength = Buffer.byteLength(json, "utf8");
  if (byteLength > MAX_SOLANA_MEMO_BYTES) {
    throw new Error(
      `Solana Memo receipt exceeds ${MAX_SOLANA_MEMO_BYTES} bytes (${byteLength} bytes).`
    );
  }
  return json;
}

export function parseMemoReceipt(raw: string): TemperMemoReceipt {
  const parsed: unknown = JSON.parse(raw);
  return TemperMemoReceiptSchema.parse(parsed);
}

export function buildMemoInstruction(
  receipt: TemperMemoReceipt,
  signer?: PublicKey
): TransactionInstruction {
  const payload = serializeMemoReceipt(receipt);
  return new TransactionInstruction({
    programId: SPL_MEMO_PROGRAM_ID,
    keys: signer ? [{ pubkey: signer, isSigner: true, isWritable: false }] : [],
    data: Buffer.from(payload, "utf8"),
  });
}

const MEMO_LOG_RE = /Program log: Memo \(len \d+\): "(.+)"$/;

export async function verifyPassportAnchorOnChain(params: {
  signature: string;
  expectedScriptSha256: string;
  expectedPoolAddress: string;
  rpcUrl?: string;
}): Promise<{ verified: boolean; reason?: string; receipt?: TemperMemoReceipt }> {
  const rpcUrl =
    params.rpcUrl?.trim() ||
    process.env.SOLANA_RPC_URL?.trim() ||
    "https://api.mainnet-beta.solana.com";
  try {
    const connection = new Connection(rpcUrl, "confirmed");
    const tx = await connection.getTransaction(params.signature, {
      commitment: "confirmed",
      maxSupportedTransactionVersion: 0,
    });
    if (!tx || tx.meta?.err) {
      return {
        verified: false,
        reason: "Transaction not found on Solana or failed execution.",
      };
    }

    const expectedShaPrefix = params.expectedScriptSha256.slice(0, 12);
    const expectedPoolPrefix = params.expectedPoolAddress.slice(0, 12);
    const logs = tx.meta?.logMessages ?? [];

    for (const line of logs) {
      const match = MEMO_LOG_RE.exec(line);
      if (!match?.[1]) continue;
      const rawMemo = match[1].replace(/\\"/g, '"').replace(/\\\\/g, "\\");
      try {
        const receipt = parseMemoReceipt(rawMemo);
        if (
          receipt.script_sha256 === expectedShaPrefix &&
          receipt.pool === expectedPoolPrefix
        ) {
          return { verified: true, receipt };
        }
      } catch {
        // Ignore non-Temper memo logs
      }
    }

    return {
      verified: false,
      reason:
        "On-chain transaction does not contain a matching Temper SPL Memo v2 receipt for this Strategy Passport.",
    };
  } catch {
    return {
      verified: false,
      reason: "Unable to verify transaction on Solana RPC. Please retry once confirmed.",
    };
  }
}
