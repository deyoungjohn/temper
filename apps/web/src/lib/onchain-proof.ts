import { DEFAULT_TEMPER_FIREWALL_PROGRAM_ID } from "@temper/core";

export const TEMPER_PROGRAM_DATA_ADDRESS = "3gnDpAwVWtmfgRVk6VQYFmGn7QLPH5Cgio8z1StaUKR1";
export const TEMPER_UPGRADE_AUTHORITY = "Hbe1Ro4bsyyD1mQ4nNPqKBUcgJcFFeLxt6vVDDYYZmjq";

export interface OnchainPolicyPdaProof {
  pda: string;
  solscanUrl: string;
  owner: string;
  policyId: string;
  maxOrderUsd: number;
  dailySpendCapUsd: number;
  dailySpentUsd: number;
  maxBasisBps: number;
  totalExecutions: number;
  paused: boolean;
  scriptSha256Prefix: string;
  allowedInputMints: string[];
  allowedOutputMints: string[];
}

export interface OnchainTxProof {
  index: number;
  signature: string;
  solscanUrl: string;
  slot: number;
  blockTimeSec: number | null;
  timestampIso: string | null;
  status: "CONFIRMED" | "ERROR";
  instruction: string;
}

export interface TemperOnchainProofPayload {
  service: "temper";
  cluster: "solana-mainnet";
  programId: string;
  programSolscanUrl: string;
  programDataAddress: string;
  upgradeAuthority: string;
  fetchedAtIso: string;
  summary: {
    confirmedTransactions: number;
    guardedSwapsExecuted: number;
    policyPdasDeployed: number;
    activePolicyPdas: number;
    revokedPolicyPdas: number;
    uniqueTraderWallets: number;
  };
  pdas: OnchainPolicyPdaProof[];
  transactions: OnchainTxProof[];
  endpoints: {
    statsPage: string;
    statsJson: string;
    statsApi: string;
    docs: string;
  };
}

const BASE58_ALPHABET = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";

function encodeBase58(bytes: Uint8Array): string {
  if (bytes.length === 0) return "";
  const digits: number[] = [0];
  for (let i = 0; i < bytes.length; i++) {
    let carry = bytes[i]!;
    for (let j = 0; j < digits.length; j++) {
      carry += digits[j]! << 8;
      digits[j] = carry % 58;
      carry = (carry / 58) | 0;
    }
    while (carry > 0) {
      digits.push(carry % 58);
      carry = (carry / 58) | 0;
    }
  }
  let out = "";
  for (let i = 0; i < bytes.length && bytes[i] === 0; i++) {
    out += "1";
  }
  for (let i = digits.length - 1; i >= 0; i--) {
    out += BASE58_ALPHABET[digits[i]!]!;
  }
  return out;
}

const CACHE_TTL_MS = 45_000;
let cachedProof: { expiresAt: number; data: TemperOnchainProofPayload } | null = null;

interface RpcProgramAccount {
  pubkey: string;
  account: {
    data: [string, string];
  };
}

interface RpcSignatureInfo {
  signature: string;
  slot: number;
  err: unknown;
  blockTime?: number | null;
}

interface RpcTxResult {
  meta?: {
    logMessages?: string[] | null;
  } | null;
}

async function solanaRpc<T>(rpcUrl: string, method: string, params: unknown[]): Promise<T | null> {
  try {
    const res = await fetch(rpcUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
      redirect: "error",
      signal: AbortSignal.timeout(12_000),
    });
    if (!res.ok) return null;
    const json = (await res.json()) as { result?: T };
    return json.result ?? null;
  } catch {
    return null;
  }
}

function decodePolicyAccount(pda: string, base64Data: string): OnchainPolicyPdaProof | null {
  try {
    const buf = Buffer.from(base64Data, "base64");
    if (buf.length < 180) return null;
    let off = 8; // Anchor discriminator
    const owner = encodeBase58(buf.subarray(off, off + 32));
    off += 32;
    const policyId = buf.readBigUInt64LE(off).toString();
    off += 8;
    // delegate (32) + oracle_signer (32)
    off += 64;

    const inLen = buf.readUInt32LE(off);
    off += 4;
    if (inLen > 16) return null;
    const allowedInputMints: string[] = [];
    for (let i = 0; i < inLen; i++) {
      allowedInputMints.push(encodeBase58(buf.subarray(off, off + 32)));
      off += 32;
    }

    const outLen = buf.readUInt32LE(off);
    off += 4;
    if (outLen > 32) return null;
    const allowedOutputMints: string[] = [];
    for (let i = 0; i < outLen; i++) {
      allowedOutputMints.push(encodeBase58(buf.subarray(off, off + 32)));
      off += 32;
    }

    const maxOrderUsd = Number(buf.readBigUInt64LE(off)) / 1e6;
    off += 8;
    const dailySpendCapUsd = Number(buf.readBigUInt64LE(off)) / 1e6;
    off += 8;
    const dailySpentUsd = Number(buf.readBigUInt64LE(off)) / 1e6;
    off += 8;
    // last_reset_day (8)
    off += 8;
    const maxBasisBps = buf.readUInt16LE(off);
    off += 2;
    // max_attestation_age_sec (4)
    off += 4;
    const scriptSha256Prefix = buf.subarray(off, off + 8).toString("hex");
    off += 32;
    const totalExecutions = Number(buf.readBigUInt64LE(off));
    off += 8;
    const paused = buf.readUInt8(off) !== 0;

    return {
      pda,
      solscanUrl: `https://solscan.io/account/${pda}`,
      owner,
      policyId,
      maxOrderUsd: Number(maxOrderUsd.toFixed(2)),
      dailySpendCapUsd: Number(dailySpendCapUsd.toFixed(2)),
      dailySpentUsd: Number(dailySpentUsd.toFixed(2)),
      maxBasisBps,
      totalExecutions,
      paused,
      scriptSha256Prefix,
      allowedInputMints,
      allowedOutputMints,
    };
  } catch {
    return null;
  }
}

function classifyInstructionFromLogs(logs: string[] | null | undefined): string {
  if (!logs || logs.length === 0) return "Guarded Firewall Tx";
  for (const line of logs) {
    if (line.includes("Instruction: ExecuteGuardedSwap")) return "Execute Guarded Swap (CPI)";
    if (line.includes("Instruction: VerifyAndRecordExecution")) return "Verify & Record Execution";
    if (line.includes("Instruction: InitializePolicy")) return "Initialize Policy PDA";
    if (line.includes("Instruction: RevokePolicy")) return "Revoke Policy PDA";
    if (line.includes("Instruction: UpdatePolicy")) return "Update Policy PDA";
    if (line.includes("Instruction: ClosePolicy")) return "Close Policy PDA";
  }
  return "Program Interaction";
}

export async function getTemperOnchainProof(forceRefresh = false): Promise<TemperOnchainProofPayload> {
  if (!forceRefresh && cachedProof && Date.now() < cachedProof.expiresAt) {
    return cachedProof.data;
  }

  const rpcUrl = (process.env.SOLANA_RPC_URL ?? "https://api.mainnet-beta.solana.com").trim();
  const programIdStr = (
    process.env.TEMPER_FIREWALL_PROGRAM_ID ??
    process.env.NEXT_PUBLIC_TEMPER_FIREWALL_PROGRAM_ID ??
    DEFAULT_TEMPER_FIREWALL_PROGRAM_ID
  ).trim();

  const [programAccounts, signatures] = await Promise.all([
    solanaRpc<RpcProgramAccount[]>(rpcUrl, "getProgramAccounts", [
      programIdStr,
      { encoding: "base64" },
    ]),
    solanaRpc<RpcSignatureInfo[]>(rpcUrl, "getSignaturesForAddress", [
      programIdStr,
      { limit: 150 },
    ]),
  ]);

  const pdas: OnchainPolicyPdaProof[] = [];
  for (const acc of programAccounts ?? []) {
    const b64 = acc.account?.data?.[0];
    if (!b64) continue;
    const decoded = decodePolicyAccount(acc.pubkey, b64);
    if (decoded) pdas.push(decoded);
  }
  pdas.sort((a, b) => b.totalExecutions - a.totalExecutions || a.pda.localeCompare(b.pda));

  const confirmedSigs = (signatures ?? []).filter((s) => s.err === null);

  // Best-effort instruction classification for the newest 12 transactions
  const labelMap = new Map<string, string>();
  try {
    const recent = confirmedSigs.slice(0, 12);
    const batchReq = recent.map((s, idx) => ({
      jsonrpc: "2.0",
      id: idx + 1,
      method: "getTransaction",
      params: [s.signature, { encoding: "json", maxSupportedTransactionVersion: 0 }],
    }));
    if (batchReq.length > 0) {
      const res = await fetch(rpcUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(batchReq),
        redirect: "error",
        signal: AbortSignal.timeout(10_000),
      });
      if (res.ok) {
        const results = (await res.json()) as Array<{ id: number; result?: RpcTxResult | null }>;
        if (Array.isArray(results)) {
          for (const item of results) {
            const sig = recent[item.id - 1]?.signature;
            if (sig && item.result?.meta?.logMessages) {
              labelMap.set(sig, classifyInstructionFromLogs(item.result.meta.logMessages));
            }
          }
        }
      }
    }
  } catch {
    // Graceful fallback if RPC skips batched getTransaction
  }

  const transactions: OnchainTxProof[] = confirmedSigs.map((s, idx) => ({
    index: idx + 1,
    signature: s.signature,
    solscanUrl: `https://solscan.io/tx/${s.signature}`,
    slot: s.slot,
    blockTimeSec: s.blockTime ?? null,
    timestampIso: s.blockTime ? new Date(s.blockTime * 1000).toISOString() : null,
    status: "CONFIRMED",
    instruction: labelMap.get(s.signature) ?? "Guarded Firewall Tx",
  }));

  const guardedSwapsExecuted = pdas.reduce((sum, p) => sum + p.totalExecutions, 0);
  const activePolicyPdas = pdas.filter((p) => !p.paused).length;
  const revokedPolicyPdas = pdas.length - activePolicyPdas;
  const uniqueTraderWallets = new Set(pdas.map((p) => p.owner)).size;

  const baseUrl = (process.env.NEXT_PUBLIC_APP_URL ?? "https://temper.incepture.dev").replace(
    /\/+$/,
    ""
  );

  const payload: TemperOnchainProofPayload = {
    service: "temper",
    cluster: "solana-mainnet",
    programId: programIdStr,
    programSolscanUrl: `https://solscan.io/account/${programIdStr}`,
    programDataAddress: TEMPER_PROGRAM_DATA_ADDRESS,
    upgradeAuthority: TEMPER_UPGRADE_AUTHORITY,
    fetchedAtIso: new Date().toISOString(),
    summary: {
      confirmedTransactions: confirmedSigs.length,
      guardedSwapsExecuted,
      policyPdasDeployed: pdas.length,
      activePolicyPdas,
      revokedPolicyPdas,
      uniqueTraderWallets,
    },
    pdas,
    transactions,
    endpoints: {
      statsPage: `${baseUrl}/stats`,
      statsJson: `${baseUrl}/stats.json`,
      statsApi: `${baseUrl}/api/stats`,
      docs: `${baseUrl}/docs`,
    },
  };

  cachedProof = { expiresAt: Date.now() + CACHE_TTL_MS, data: payload };
  return payload;
}
