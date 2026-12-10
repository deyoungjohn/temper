import {
  AddressLookupTableAccount,
  Connection,
  Keypair,
  PublicKey,
  TransactionInstruction,
  TransactionMessage,
  VersionedTransaction,
} from "@solana/web3.js";
import { buildMemoInstruction, type TemperMemoReceipt } from "./memo.js";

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
  jupiterBaseUrl?: string;
  fetchFn?: typeof fetch;
}): Promise<JupiterQuoteResponse> {
  const baseUrl = getJupiterBaseUrl(params.jupiterBaseUrl);
  const fetchFn = params.fetchFn ?? fetch;
  const slippage = params.slippageBps ?? 50;
  const url = `${baseUrl}/v6/quote?inputMint=${params.inputMint}&outputMint=${params.outputMint}&amount=${Math.round(
    params.amountBaseUnits
  )}&slippageBps=${slippage}`;

  const res = await fetchFn(url, { headers: { accept: "application/json" } });
  if (!res.ok) {
    throw new Error(`Jupiter quote HTTP ${res.status}`);
  }
  return (await res.json()) as JupiterQuoteResponse;
}

export async function fetchJupiterSwapInstructions(params: {
  quoteResponse: JupiterQuoteResponse;
  userPublicKey: string;
  jupiterBaseUrl?: string;
  fetchFn?: typeof fetch;
}): Promise<JupiterSwapInstructionsResponse> {
  const baseUrl = getJupiterBaseUrl(params.jupiterBaseUrl);
  const fetchFn = params.fetchFn ?? fetch;
  const res = await fetchFn(`${baseUrl}/v6/swap-instructions`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      accept: "application/json",
    },
    body: JSON.stringify({
      quoteResponse: params.quoteResponse,
      userPublicKey: params.userPublicKey,
      wrapAndUnwrapSol: true,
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
