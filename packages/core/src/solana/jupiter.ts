import {
  AddressLookupTableAccount,
  Connection,
  Keypair,
  PublicKey,
  TransactionInstruction,
  TransactionMessage,
  VersionedTransaction,
} from "@solana/web3.js";
import { buildMemoInstruction, serializeMemoReceipt, type TemperMemoReceipt } from "./memo.js";

const USDC_MINT = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const FALLBACK_BLOCKHASH = "11111111111111111111111111111111";
const SOLANA_BASE58_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const OUTBOUND_FETCH_TIMEOUT_MS = 8_000;

export interface JupiterQuoteResponse {
  inputMint: string;
  inAmount: string;
  outputMint: string;
  outAmount: string;
  otherAmountThreshold: string;
  swapMode: string;
  slippageBps: number;
  priceImpactPct: string;
  routePlan: unknown[];
}

export interface JupiterSerializedInstruction {
  programId: string;
  accounts: Array<{ pubkey: string; isSigner: boolean; isWritable: boolean }>;
  data: string;
}

export interface JupiterSwapInstructionsResponse {
  computeBudgetInstructions?: JupiterSerializedInstruction[];
  setupInstructions?: JupiterSerializedInstruction[];
  swapInstruction: JupiterSerializedInstruction;
  cleanupInstruction?: JupiterSerializedInstruction | null;
  addressLookupTableAddresses?: string[];
}

function getJupiterBaseUrl(override?: string): string {
  const raw = (override ?? process.env.JUPITER_API_BASE_URL ?? "https://api.jup.ag/swap/v1").replace(
    /\/+$/,
    ""
  );
  return raw.includes("quote-api.jup.ag") ? "https://api.jup.ag/swap/v1" : raw;
}

function resolveJupiterEndpoint(baseUrl: string, leaf: "quote" | "swap-instructions"): string {
  if (baseUrl.endsWith("/swap/v1") || baseUrl.endsWith("/v6")) {
    return `${baseUrl}/${leaf}`;
  }
  return `${baseUrl}/swap/v1/${leaf}`;
}

function getJupiterHeaders(extra?: Record<string, string>): Record<string, string> {
  const headers: Record<string, string> = { accept: "application/json", ...extra };
  const apiKey = process.env.JUPITER_API_KEY?.trim();
  if (apiKey) headers["x-api-key"] = apiKey;
  return headers;
}

export function loadScopedPolicyKeypair(secretKeyJson?: string): Keypair {
  const raw = (secretKeyJson ?? process.env.EXECUTION_WALLET_SECRET_KEY ?? "").trim();
  if (!raw) {
    throw new Error("EXECUTION_WALLET_SECRET_KEY is not configured.");
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error("EXECUTION_WALLET_SECRET_KEY must be a JSON byte array ([...]).");
  }
  if (!Array.isArray(parsed) || parsed.length !== 64) {
    throw new Error("EXECUTION_WALLET_SECRET_KEY must be a 64-byte JSON array.");
  }
  return Keypair.fromSecretKey(Uint8Array.from(parsed as number[]));
}

export async function fetchJupiterQuote(params: {
  inputMint: string;
  outputMint: string;
  amountBaseUnits: number;
  slippageBps?: number;
  maxAccounts?: number;
  dexes?: string;
  onlyDirectRoutes?: boolean;
  instructionVersion?: "V1" | "V2";
  jupiterBaseUrl?: string;
  fetchFn?: typeof fetch;
}): Promise<JupiterQuoteResponse> {
  if (!SOLANA_BASE58_RE.test(params.inputMint) || !SOLANA_BASE58_RE.test(params.outputMint)) {
    throw new Error("Invalid Solana mint address for Jupiter quote.");
  }
  const baseUrl = getJupiterBaseUrl(params.jupiterBaseUrl);
  const fetchFn = params.fetchFn ?? fetch;
  const slippage = Math.max(1, Math.min(500, Math.round(params.slippageBps ?? 50)));
  const endpoint = resolveJupiterEndpoint(baseUrl, "quote");
  const qs = new URLSearchParams({
    inputMint: params.inputMint,
    outputMint: params.outputMint,
    amount: String(Math.max(1, Math.round(params.amountBaseUnits))),
    slippageBps: String(slippage),
    ...(params.instructionVersion === "V1" ? {} : { instructionVersion: params.instructionVersion ?? "V2" }),
    ...(params.maxAccounts ? { maxAccounts: String(params.maxAccounts) } : {}),
    ...(params.dexes ? { dexes: params.dexes } : {}),
    ...(params.onlyDirectRoutes ? { onlyDirectRoutes: "true" } : {}),
  });
  const url = `${endpoint}?${qs.toString()}`;

  const res = await fetchFn(url, {
    redirect: "error",
    headers: getJupiterHeaders(),
    signal: AbortSignal.timeout(OUTBOUND_FETCH_TIMEOUT_MS),
  });
  if (!res.ok) {
    throw new Error(`Jupiter quote HTTP ${res.status}`);
  }
  return (await res.json()) as JupiterQuoteResponse;
}

export async function fetchJupiterSwapInstructions(params: {
  quoteResponse: JupiterQuoteResponse;
  userPublicKey: string;
  destinationTokenAccount?: string;
  useSharedAccounts?: boolean;
  wrapAndUnwrapSol?: boolean;
  jupiterBaseUrl?: string;
  fetchFn?: typeof fetch;
}): Promise<JupiterSwapInstructionsResponse> {
  const baseUrl = getJupiterBaseUrl(params.jupiterBaseUrl);
  const fetchFn = params.fetchFn ?? fetch;
  const endpoint = resolveJupiterEndpoint(baseUrl, "swap-instructions");
  const res = await fetchFn(endpoint, {
    method: "POST",
    redirect: "error",
    headers: getJupiterHeaders({ "content-type": "application/json" }),
    signal: AbortSignal.timeout(OUTBOUND_FETCH_TIMEOUT_MS),
    body: JSON.stringify({
      quoteResponse: params.quoteResponse,
      userPublicKey: params.userPublicKey,
      ...(params.destinationTokenAccount ? { destinationTokenAccount: params.destinationTokenAccount } : {}),
      ...(params.useSharedAccounts !== undefined ? { useSharedAccounts: params.useSharedAccounts } : {}),
      wrapAndUnwrapSol: params.wrapAndUnwrapSol ?? true,
      dynamicComputeUnitLimit: true,
    }),
  });
  if (!res.ok) {
    throw new Error(`Jupiter swap-instructions HTTP ${res.status}`);
  }
  return (await res.json()) as JupiterSwapInstructionsResponse;
}

function deserializeInstruction(ix: JupiterSerializedInstruction): TransactionInstruction {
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

export function buildMemoAnchorTransaction(params: {
  payer: PublicKey;
  receipt: TemperMemoReceipt;
  recentBlockhash: string;
}): VersionedTransaction {
  const memoIx = buildMemoInstruction(params.receipt, params.payer);
  const messageV0 = new TransactionMessage({
    payerKey: params.payer,
    recentBlockhash: params.recentBlockhash,
    instructions: [memoIx],
  }).compileToV0Message();

  return new VersionedTransaction(messageV0);
}

export async function buildVersionedSwapWithMemo(params: {
  connection: Connection;
  payer: PublicKey;
  swapInstructions: JupiterSwapInstructionsResponse;
  receipt: TemperMemoReceipt;
}): Promise<VersionedTransaction> {
  const instructions: TransactionInstruction[] = [];

  for (const ix of params.swapInstructions.computeBudgetInstructions ?? []) {
    instructions.push(deserializeInstruction(ix));
  }
  for (const ix of params.swapInstructions.setupInstructions ?? []) {
    instructions.push(deserializeInstruction(ix));
  }
  instructions.push(deserializeInstruction(params.swapInstructions.swapInstruction));
  if (params.swapInstructions.cleanupInstruction) {
    instructions.push(deserializeInstruction(params.swapInstructions.cleanupInstruction));
  }
  instructions.push(buildMemoInstruction(params.receipt, params.payer));

  const altAddresses = params.swapInstructions.addressLookupTableAddresses ?? [];
  const lookupTableAccounts: AddressLookupTableAccount[] = [];
  if (altAddresses.length > 0) {
    const accountsInfo = await params.connection.getMultipleAccountsInfo(
      altAddresses.map((addr) => new PublicKey(addr))
    );
    for (let i = 0; i < accountsInfo.length; i++) {
      const info = accountsInfo[i];
      const addr = altAddresses[i];
      if (info && addr) {
        lookupTableAccounts.push(
          new AddressLookupTableAccount({
            key: new PublicKey(addr),
            state: AddressLookupTableAccount.deserialize(info.data),
          })
        );
      }
    }
  }

  const { blockhash } = await params.connection.getLatestBlockhash("confirmed");
  const messageV0 = new TransactionMessage({
    payerKey: params.payer,
    recentBlockhash: blockhash,
    instructions,
  }).compileToV0Message(lookupTableAccounts);

  return new VersionedTransaction(messageV0);
}

export async function buildBlinkMirrorTransaction(params: {
  account: string;
  outputMint?: string;
  amountUsd: number;
  receipt: TemperMemoReceipt;
  mode?: "mirror" | "anchor";
  rpcUrl?: string;
  jupiterBaseUrl?: string;
  fetchFn?: typeof fetch;
}): Promise<{
  transactionBase64: string;
  txKind: "jupiter-swap-with-memo" | "spl-memo-v2-anchor";
  memoBytes: number;
  recentBlockhash: string;
}> {
  const payer = new PublicKey(params.account);
  const serializedMemo = serializeMemoReceipt(params.receipt);
  const memoBytes = Buffer.byteLength(serializedMemo, "utf8");
  const rpcUrl = params.rpcUrl ?? process.env.SOLANA_RPC_URL ?? "https://api.mainnet-beta.solana.com";
  const connection = new Connection(rpcUrl, "confirmed");

  if (params.mode !== "anchor" && params.outputMint) {
    try {
      const quoteResponse = await fetchJupiterQuote({
        inputMint: USDC_MINT,
        outputMint: params.outputMint,
        amountBaseUnits: Math.round(params.amountUsd * 1_000_000),
        slippageBps: 50,
        jupiterBaseUrl: params.jupiterBaseUrl,
        fetchFn: params.fetchFn,
      });
      const swapInstructions = await fetchJupiterSwapInstructions({
        quoteResponse,
        userPublicKey: payer.toBase58(),
        jupiterBaseUrl: params.jupiterBaseUrl,
        fetchFn: params.fetchFn,
      });
      const vtx = await buildVersionedSwapWithMemo({
        connection,
        payer,
        swapInstructions,
        receipt: params.receipt,
      });
      return {
        transactionBase64: Buffer.from(vtx.serialize()).toString("base64"),
        txKind: "jupiter-swap-with-memo",
        memoBytes,
        recentBlockhash: vtx.message.recentBlockhash,
      };
    } catch {
      // Fall back cleanly to a valid SPL Memo v2 VersionedTransaction anchor
    }
  }

  let recentBlockhash = FALLBACK_BLOCKHASH;
  try {
    const latest = await connection.getLatestBlockhash("confirmed");
    recentBlockhash = latest.blockhash;
  } catch {
    // Offline/sandbox fallback keeps valid base58 blockhash for deterministic serialization
  }

  const vtx = buildMemoAnchorTransaction({
    payer,
    receipt: params.receipt,
    recentBlockhash,
  });

  return {
    transactionBase64: Buffer.from(vtx.serialize()).toString("base64"),
    txKind: "spl-memo-v2-anchor",
    memoBytes,
    recentBlockhash,
  };
}

export async function executeScopedSwapWithMemo(params: {
  connection: Connection;
  keypair: Keypair;
  quoteResponse: JupiterQuoteResponse;
  receipt: TemperMemoReceipt;
  jupiterBaseUrl?: string;
  fetchFn?: typeof fetch;
}): Promise<{ signature: string; memoJson: string }> {
  const swapInstructions = await fetchJupiterSwapInstructions({
    quoteResponse: params.quoteResponse,
    userPublicKey: params.keypair.publicKey.toBase58(),
    jupiterBaseUrl: params.jupiterBaseUrl,
    fetchFn: params.fetchFn,
  });

  const tx = await buildVersionedSwapWithMemo({
    connection: params.connection,
    payer: params.keypair.publicKey,
    swapInstructions,
    receipt: params.receipt,
  });

  tx.sign([params.keypair]);
  const signature = await params.connection.sendTransaction(tx, {
    maxRetries: 3,
    skipPreflight: false,
  });

  return {
    signature,
    memoJson: JSON.stringify(params.receipt),
  };
}
