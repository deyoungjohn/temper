import { randomUUID } from "node:crypto";
import { Connection, Keypair, PublicKey, TransactionMessage, VersionedTransaction } from "@solana/web3.js";
import { ALLOWLISTED_ALL_MINTS } from "../firewall/guard.js";
import { MarketDataClient } from "../market-data/client.js";
import { findVerifiedPool } from "../market-data/registry.js";
import { runPineBacktestSandboxed } from "../pine/sandbox.js";
import {
  buildAtomicFirewallSwapTransaction,
  buildCreateAtaIdempotentInstruction,
  buildOwnerSetupTransaction,
  buildRevokePolicyInstruction,
  buildExecuteGuardedSwapInstruction,
  deriveAssociatedTokenAddress,
  SPL_TOKEN_PROGRAM_ID,
  createCoinGeckoAttestationInstruction,
  derivePolicyPda,
  getFirewallProgramId,
  sha256HexToBytes,
} from "../solana/firewall-program.js";
import {
  fetchJupiterQuote,
  fetchJupiterSwapInstructions,
  loadScopedPolicyKeypair,
} from "../solana/jupiter.js";
import { decryptPineScript, sha256Script } from "./crypto.js";
import { appendBotExecution, getBotById, listBots, updateBotStatus } from "./store.js";
import type { BotExecutionRecord, LiveBotRecord } from "./types.js";

function loadOptionalKeypair(envVar: string): Keypair | null {
  const raw = (process.env[envVar] ?? "").trim();
  if (!raw) return null;
  if (raw.startsWith("[")) {
    try {
      const arr = JSON.parse(raw) as unknown;
      if (Array.isArray(arr) && arr.length === 64) {
        return Keypair.fromSecretKey(Uint8Array.from(arr as number[]));
      }
    } catch {
      return null;
    }
  }
  try {
    const buf = Buffer.from(raw, "base64");
    if (buf.length === 64) {
      return Keypair.fromSecretKey(new Uint8Array(buf));
    }
  } catch {
    return null;
  }
  return null;
}

export async function fetchSolUsdSpotPrice(): Promise<number> {
  const apiKey = process.env.MARKET_DATA_API_KEY?.trim();
  const baseUrl = apiKey
    ? "https://pro-api.coingecko.com/api/v3"
    : "https://api.coingecko.com/api/v3";
  const headers: Record<string, string> = { accept: "application/json" };
  if (apiKey) headers["x-cg-pro-api-key"] = apiKey;

  try {
    const res = await fetch(
      `${baseUrl}/simple/price?ids=solana&vs_currencies=usd`,
      { headers, signal: AbortSignal.timeout(5_000) }
    );
    if (res.ok) {
      const json = (await res.json()) as { solana?: { usd?: number } };
      const px = json.solana?.usd;
      if (typeof px === "number" && Number.isFinite(px) && px > 0) {
        return px;
      }
    }
  } catch {
    // Fall through to default safe estimate for paper quotes
  }
  return 150;
}

const JUPITER_ERROR_NAMES: Record<string, string> = {
  "0x1771": "SlippageToleranceExceeded",
  "0x1778": "NotEnoughAccountKeys",
  "0x177e": "IncorrectTokenProgramID",
  "0x1788": "InsufficientFunds",
  "0x1789": "InvalidTokenAccount",
};

export function classifyLiveSwapError(err: unknown, delegatePubkey?: string): string {
  const rawMsg = err instanceof Error ? err.message : String(err ?? "Onchain swap execution failed.");
  const logs =
    typeof err === "object" && err !== null && Array.isArray((err as { transactionLogs?: unknown }).transactionLogs)
      ? (err as { transactionLogs: string[] }).transactionLogs
      : [];
  const combined = `${rawMsg}\n${logs.join("\n")}`;
  const shortDel = delegatePubkey
    ? `${delegatePubkey.slice(0, 4)}...${delegatePubkey.slice(-4)}`
    : "delegate";

  if (/may not be used to pay transaction fees|Attempt to debit an account but found no record of a prior credit/i.test(combined)) {
    return `Worker execution wallet (${shortDel}) has 0 SOL and cannot pay transaction fees.`;
  }
  if (
    /insufficient lamports|Program 11111111111111111111111111111111 failed: custom program error: 0x1/i.test(
      combined
    )
  ) {
    return `Worker execution wallet (${shortDel}) has insufficient SOL for transaction fees or ATA rent.`;
  }
  if (/InstructionFallbackNotFound|custom program error: 0x65/i.test(combined)) {
    return "Onchain firewall program needs upgrade to execute_guarded_swap.";
  }
  if (/PolicyNotTokenDelegate|custom program error: 0x1782/i.test(combined)) {
    return "Token account delegate points to a newer bot — pause or revoke this older bot.";
  }
  const jupMatch = combined.match(
    /Program JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4 failed: custom program error: (0x[0-9a-f]+)/i
  );
  if (jupMatch) {
    const code = jupMatch[1].toLowerCase();
    const label = JUPITER_ERROR_NAMES[code];
    return label
      ? `Jupiter swap failed (${code}: ${label}).`
      : `Jupiter swap failed (${code}).`;
  }
  if (
    /Program (TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA|TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb) failed: custom program error: 0x1|Error: insufficient funds|OwnerMismatch|InvalidDelegate/i.test(
      combined
    )
  ) {
    return "Insufficient delegated token balance or allowance on Policy PDA.";
  }
  const simMatch = rawMsg.match(/Transaction simulation failed:\s*([^\n.]+)/i);
  if (simMatch) {
    return `Onchain swap simulation failed: ${simMatch[1].trim()}.`;
  }
  return "Onchain swap simulation failed — check worker logs for details.";
}

export function getWorkerPublicConfig(): {
  programId: string;
  delegatePubkey: string;
  oraclePubkey: string;
  liveExecutionEnabled: boolean;
  rpcClusterLabel: string;
} {
  const delegate = loadOptionalKeypair("EXECUTION_WALLET_SECRET_KEY");
  const oracle = loadOptionalKeypair("TEMPER_ORACLE_SECRET_KEY") ?? delegate;
  const rpcUrl = (process.env.SOLANA_RPC_URL ?? "https://api.mainnet-beta.solana.com").trim();
  const rpcClusterLabel = rpcUrl.includes("127.0.0.1") || rpcUrl.includes("localhost")
    ? "Mainnet Fork (Local Surfpool)"
    : rpcUrl.includes("devnet")
    ? "Solana Devnet"
    : "Solana Mainnet";

  return {
    programId: getFirewallProgramId().toBase58(),
    delegatePubkey:
      delegate?.publicKey.toBase58() ??
      process.env.NEXT_PUBLIC_TEMPER_DELEGATE_PUBKEY ??
      "11111111111111111111111111111111",
    oraclePubkey:
      oracle?.publicKey.toBase58() ??
      process.env.NEXT_PUBLIC_TEMPER_ORACLE_PUBKEY ??
      "11111111111111111111111111111111",
    liveExecutionEnabled: process.env.TEMPER_LIVE_EXECUTION === "true" && Boolean(delegate),
    rpcClusterLabel,
  };
}

export async function executeBotTick(
  botId: string,
  options: { force?: boolean; storePath?: string } = {}
): Promise<BotExecutionRecord> {
  const bot = getBotById(botId, options.storePath);
  if (!bot) {
    throw new Error("Bot not found.");
  }

  const nowIso = new Date().toISOString();
  const makeRecord = (
    partial: Partial<BotExecutionRecord> & Pick<BotExecutionRecord, "status" | "reason">
  ): BotExecutionRecord => ({
    id: `exec_${randomUUID().slice(0, 10)}`,
    executedAt: nowIso,
    mode: bot.executionMode,
    fundingAsset: bot.fundingAsset,
    inputMint: bot.inputMint,
    outputMint: bot.outputMint,
    ticker: bot.ticker,
    inputAmountUi: 0,
    estimatedOutputUi: 0,
    orderUsd: bot.orderUsd,
    basisBps: 0,
    signature: null,
    explorerUrl: null,
    ...partial,
  });

  if (bot.status !== "ACTIVE") {
    const rec = makeRecord({
      status: "SKIPPED",
      reason: `Bot is ${(bot.status ?? "PAUSED").toLowerCase()}; execution skipped.`,
    });
    appendBotExecution(bot.id, rec, options.storePath);
    return rec;
  }

  const todayUtcDay = nowIso.slice(0, 10);
  const lastEvalDay = bot.lastEvaluatedAt ? bot.lastEvaluatedAt.slice(0, 10) : null;
  const effectiveDailySpent = lastEvalDay && lastEvalDay !== todayUtcDay ? 0 : bot.dailySpentUsd;
  const latestExec = bot.executions[0] ?? null;
  const isDuplicateScheduledBlock = (reason: string): boolean => {
    if (options.force || !latestExec || latestExec.status !== "BLOCKED") return false;
    return latestExec.reason === reason && latestExec.executedAt.slice(0, 10) === todayUtcDay;
  };

  if (effectiveDailySpent + bot.orderUsd > bot.dailySpendCapUsd) {
    const capReason = `Daily spend cap ($${bot.dailySpendCapUsd.toFixed(2)}) reached.`;
    if (isDuplicateScheduledBlock(capReason)) {
      return makeRecord({ status: "SKIPPED", reason: capReason });
    }
    const rec = makeRecord({
      status: "BLOCKED",
      reason: capReason,
    });
    appendBotExecution(bot.id, rec, options.storePath);
    return rec;
  }

  // 1. Decrypt Pine script in worker memory and verify SHA-256 fingerprint
  const source = decryptPineScript(bot.encryptedScript, bot.ownerWallet);
  if (sha256Script(source) !== bot.scriptSha256) {
    const rec = makeRecord({
      status: "BLOCKED",
      reason: "Encrypted strategy fingerprint mismatch.",
    });
    appendBotExecution(bot.id, rec, options.storePath);
    return rec;
  }

  // 2. Fetch live CoinGecko OHLCV + basis snapshot
  const client = new MarketDataClient();
  const [bars, basis] = await Promise.all([
    client.getPoolOhlcv(bot.poolAddress, bot.timeframe),
    client.getBasisSnapshot(bot.poolAddress),
  ]);

  const absBasisBps = Math.abs(Math.round(basis.basisBps));
  if (absBasisBps > bot.maxBasisBps) {
    const rec = makeRecord({
      status: "BLOCKED",
      basisBps: absBasisBps,
      reason: `CoinGecko basis spread (${absBasisBps} bps) exceeds onchain policy cap (${bot.maxBasisBps} bps).`,
    });
    appendBotExecution(bot.id, rec, options.storePath);
    return rec;
  }

  // 3. Evaluate decrypted Pine script on latest bars
  const pool = findVerifiedPool(bot.poolAddress);
  const candles = bars.map((b) => ({
    time: b.timestampSec,
    open: b.open,
    high: b.high,
    low: b.low,
    close: b.close,
    volume: b.volumeUsd,
  }));

  const evalRes = await runPineBacktestSandboxed(source, candles, {
    symbol: pool?.pairLabel ?? `${bot.ticker}/USDC`,
    timeframe: bot.timeframe,
    timezone: "UTC",
    currency: "USDC",
  });

  const latestBarTime = candles[candles.length - 1]?.time ?? 0;
  if (!options.force && bot.lastBarTimeSec && latestBarTime > 0 && latestBarTime <= bot.lastBarTimeSec) {
    return makeRecord({
      status: "SKIPPED",
      basisBps: absBasisBps,
      reason: "Waiting for next candle close before evaluating again.",
    });
  }

  const hasNewOpenEntry =
    Boolean(evalRes.openPosition) ||
    (evalRes.trades.length > 0 &&
      evalRes.trades[evalRes.trades.length - 1]!.entryTime >= latestBarTime - 7200);

  if (!options.force && !hasNewOpenEntry) {
    const rec = makeRecord({
      status: "SKIPPED",
      basisBps: absBasisBps,
      reason: "No new entry signal on latest closed bar.",
    });
    updateBotStatus(bot.id, { lastEvaluatedAt: nowIso, lastBarTimeSec: latestBarTime }, options.storePath);
    return rec;
  }

  // 4. Compute input base units for SOL (WSOL) or USDC
  const solUsdPrice = bot.fundingAsset === "SOL" ? await fetchSolUsdSpotPrice() : 1;
  const inputDecimals = bot.fundingAsset === "SOL" ? 9 : 6;
  const inputAmountUi =
    bot.fundingAsset === "SOL" ? bot.orderUsd / solUsdPrice : bot.orderUsd;
  const inputAmountBase = BigInt(
    Math.max(1, Math.round(inputAmountUi * Math.pow(10, inputDecimals)))
  );
  const inputUsdPriceE6 = BigInt(Math.round(solUsdPrice * 1_000_000));
  const outputSpotUsd = basis.globalRefPriceUsd > 0 ? basis.globalRefPriceUsd : basis.solanaPoolPriceUsd > 0 ? basis.solanaPoolPriceUsd : 100;
  const outputUsdPriceE6 = BigInt(Math.round(outputSpotUsd * 1_000_000));
  const outputDecimals = 8;

  // 5. Fetch Jupiter Swap V1 quote (falls back to spot estimate in offline paper mode)
  let quote: Awaited<ReturnType<typeof fetchJupiterQuote>> | null = null;
  let estimatedOutputUi = bot.orderUsd / outputSpotUsd;
  // Exclude closed-source prop AMMs (e.g. GoonFi V2) that reject PDA/delegated CPI signers
  // with "Invalid account owner"; prefer direct single-hop standard AMMs first.
  const CPI_SAFE_DEXES = "Whirlpool,Raydium CLMM,Meteora DLMM,Raydium,Orca V2,Raydium CP";
  try {
    try {
      quote = await fetchJupiterQuote({
        inputMint: bot.inputMint,
        outputMint: bot.outputMint,
        amountBaseUnits: Number(inputAmountBase),
        slippageBps: Math.min(100, bot.maxBasisBps),
        maxAccounts: 24,
        dexes: CPI_SAFE_DEXES,
        onlyDirectRoutes: true,
        instructionVersion: "V1",
      });
    } catch {
      quote = await fetchJupiterQuote({
        inputMint: bot.inputMint,
        outputMint: bot.outputMint,
        amountBaseUnits: Number(inputAmountBase),
        slippageBps: Math.min(100, bot.maxBasisBps),
        maxAccounts: 24,
        dexes: CPI_SAFE_DEXES,
        instructionVersion: "V1",
      });
    }
    estimatedOutputUi = Number(quote.outAmount) / Math.pow(10, outputDecimals);
  } catch {
    quote = null;
  }

  // 6. Live atomic execution path: Ed25519 CoinGecko Attestation + temper_firewall + Jupiter Swap + Memo
  const liveEnabled =
    process.env.TEMPER_LIVE_EXECUTION === "true" && bot.executionMode === "LIVE";
  const delegateKeypair = loadOptionalKeypair("EXECUTION_WALLET_SECRET_KEY");

  if (liveEnabled && delegateKeypair && !quote) {
    const rec = makeRecord({
      mode: "LIVE",
      status: "BLOCKED",
      basisBps: absBasisBps,
      reason: "Live Jupiter swap quote unavailable for this order size or pool.",
    });
    updateBotStatus(bot.id, { lastEvaluatedAt: nowIso }, options.storePath);
    appendBotExecution(bot.id, rec, options.storePath);
    return rec;
  }

  if (liveEnabled && !delegateKeypair) {
    const rec = makeRecord({
      mode: "LIVE",
      status: "BLOCKED",
      basisBps: absBasisBps,
      reason: "Worker execution wallet is not configured on the server.",
    });
    updateBotStatus(bot.id, { lastEvaluatedAt: nowIso }, options.storePath);
    appendBotExecution(bot.id, rec, options.storePath);
    return rec;
  }

  if (liveEnabled && delegateKeypair && quote) {
    try {
      const oracleKeypair =
        loadOptionalKeypair("TEMPER_ORACLE_SECRET_KEY") ?? delegateKeypair;
      const rpcUrl = process.env.SOLANA_RPC_URL ?? "https://api.mainnet-beta.solana.com";
      const connection = new Connection(rpcUrl, "confirmed");
      const policyPda = new PublicKey(bot.policyPda);
    const inputMintPk = new PublicKey(bot.inputMint);
    const outputMintPk = new PublicKey(bot.outputMint);
    const slot = await connection.getSlot("confirmed");
    const clusterTime = await connection.getBlockTime(slot).catch(() => null);
    const attestedAtUnix = BigInt(
      typeof clusterTime === "number" && clusterTime > 0
        ? clusterTime
        : Math.floor(Date.now() / 1000)
    );

    const ed25519Ix = createCoinGeckoAttestationInstruction({
      oracleKeypair,
      policyPda,
      inputMint: inputMintPk,
      outputMint: outputMintPk,
      inputUsdPriceE6,
      outputUsdPriceE6,
      attestedAtUnix,
    });

    const ownerPk = new PublicKey(bot.ownerWallet);
    const [inputMintInfo, outputMintInfo] = await Promise.all([
      connection.getAccountInfo(inputMintPk, "confirmed"),
      connection.getAccountInfo(outputMintPk, "confirmed"),
    ]);
    const inputTokenProgramId = inputMintInfo?.owner ?? SPL_TOKEN_PROGRAM_ID;
    const outputTokenProgramId = outputMintInfo?.owner ?? SPL_TOKEN_PROGRAM_ID;
    const ownerInputAta = deriveAssociatedTokenAddress(ownerPk, inputMintPk, inputTokenProgramId);
    const ownerOutputAta = deriveAssociatedTokenAddress(ownerPk, outputMintPk, outputTokenProgramId);
    const { instruction: ensureOutputAtaIx } = buildCreateAtaIdempotentInstruction({
      payer: delegateKeypair.publicKey,
      owner: ownerPk,
      mint: outputMintPk,
      tokenProgramId: outputTokenProgramId,
    });

    const swapIxs = await fetchJupiterSwapInstructions({
      quoteResponse: quote,
      userPublicKey: policyPda.toBase58(),
      useSharedAccounts: true,
      wrapAndUnwrapSol: false,
    });

    const guardedSwapIx = buildExecuteGuardedSwapInstruction({
      delegate: delegateKeypair.publicKey,
      policyPda,
      ownerInputAta,
      ownerOutputAta,
      inputMint: inputMintPk,
      outputMint: outputMintPk,
      inputAmountBase,
      inputDecimals,
      expectedOutputAmountBase: BigInt(quote.outAmount),
      outputDecimals,
      inputUsdPriceE6,
      outputUsdPriceE6,
      attestedAtUnix,
      scriptSha256: sha256HexToBytes(bot.scriptSha256),
      swapInstruction: swapIxs.swapInstruction,
      inputTokenProgramId,
      outputTokenProgramId,
      programId: new PublicKey(bot.programId),
    });

    const tx = await buildAtomicFirewallSwapTransaction({
      connection,
      payer: delegateKeypair.publicKey,
      ed25519AttestationIx: ed25519Ix,
      guardedSwapIx,
      preSwapSetupInstructions: [ensureOutputAtaIx],
      swapInstructions: swapIxs,
      receipt: null,
    });

    tx.sign([delegateKeypair]);
    const sig = await connection.sendRawTransaction(tx.serialize(), {
      skipPreflight: false,
      maxRetries: 3,
    });
    await connection.confirmTransaction(sig, "confirmed");

    const rec = makeRecord({
      mode: "LIVE",
      status: "EXECUTED",
      inputAmountUi: Number(inputAmountUi.toFixed(6)),
      estimatedOutputUi: Number(estimatedOutputUi.toFixed(6)),
      basisBps: absBasisBps,
      signature: sig,
      explorerUrl: `https://solscan.io/tx/${sig}`,
      reason: `Atomic ${bot.fundingAsset} -> ${bot.ticker} swap verified onchain by temper_firewall.`,
    });
      updateBotStatus(bot.id, { lastEvaluatedAt: nowIso, lastBarTimeSec: latestBarTime }, options.storePath);
      appendBotExecution(bot.id, rec, options.storePath);
      return rec;
    } catch (liveErr) {
      const friendlyReason = classifyLiveSwapError(liveErr, delegateKeypair.publicKey.toBase58());
      console.error(`[temper-worker] Live swap failed for bot ${bot.id}:`, liveErr);
      const failRec = makeRecord({
        mode: "LIVE",
        status: "BLOCKED",
        basisBps: absBasisBps,
        reason: friendlyReason,
      });
      const isSupersededDelegate = /newer bot/i.test(friendlyReason);
      if (isSupersededDelegate && !options.force) {
        updateBotStatus(bot.id, { status: "PAUSED", lastEvaluatedAt: nowIso }, options.storePath);
      } else {
        updateBotStatus(bot.id, { lastEvaluatedAt: nowIso }, options.storePath);
      }
      if (!isDuplicateScheduledBlock(friendlyReason)) {
        appendBotExecution(bot.id, failRec, options.storePath);
      }
      return failRec;
    }
  }

  // 7. Paper / Shadow simulated execution receipt
  const simRec = makeRecord({
    mode: "PAPER",
    status: "SIMULATED",
    inputAmountUi: Number(inputAmountUi.toFixed(6)),
    estimatedOutputUi: Number(estimatedOutputUi.toFixed(6)),
    basisBps: absBasisBps,
    reason: `Simulated ${bot.fundingAsset} -> ${bot.ticker} DCA fill within ±${bot.maxBasisBps} bps CoinGecko attestation.`,
  });
  updateBotStatus(bot.id, { lastEvaluatedAt: nowIso, lastBarTimeSec: latestBarTime }, options.storePath);
  appendBotExecution(bot.id, simRec, options.storePath);
  return simRec;
}

export async function runActiveBotsCycle(storePath?: string): Promise<{
  checked: number;
  executed: number;
}> {
  const active: LiveBotRecord[] = listBots(storePath).filter((b) => b.status === "ACTIVE");
  let executed = 0;
  for (const bot of active) {
    try {
      const rec = await executeBotTick(bot.id, { force: false, storePath });
      if (rec.status === "EXECUTED" || rec.status === "SIMULATED") {
        executed += 1;
      }
    } catch (err) {
      console.error(`[temper-worker] Bot ${bot.id} tick failed:`, err);
      const rawMsg = err instanceof Error ? err.message : "";
      const friendly = /TEMPER_BOT_ENCRYPTION_KEY/i.test(rawMsg)
        ? "Worker missing bot encryption key — check .env.local and restart worker."
        : "Worker tick encountered an unexpected error — check worker logs.";
      const nowIso = new Date().toISOString();
      updateBotStatus(bot.id, { lastEvaluatedAt: nowIso }, storePath);
      appendBotExecution(
        bot.id,
        {
          id: `exec_${randomUUID().slice(0, 10)}`,
          executedAt: nowIso,
          mode: bot.executionMode,
          fundingAsset: bot.fundingAsset,
          inputMint: bot.inputMint,
          outputMint: bot.outputMint,
          ticker: bot.ticker,
          inputAmountUi: 0,
          estimatedOutputUi: 0,
          orderUsd: bot.orderUsd,
          basisBps: 0,
          signature: null,
          explorerUrl: null,
          status: "BLOCKED",
          reason: friendly,
        },
        storePath
      );
    }
  }
  return { checked: active.length, executed };
}

export function resolveEquityMintForTicker(ticker: string): string | null {
  return (ALLOWLISTED_ALL_MINTS as Record<string, string>)[ticker] ?? null;
}

export function derivePolicyPdaBase58(
  ownerWallet: string,
  policyId: bigint,
  programIdOverride?: string
): string {
  const programId = getFirewallProgramId(programIdOverride);
  const [pda] = derivePolicyPda(new PublicKey(ownerWallet), policyId, programId);
  return pda.toBase58();
}

export async function buildUnsignedBotSetupTxBase64(params: {
  ownerWallet: string;
  policyId: bigint;
  delegatePubkey: string;
  oraclePubkey: string;
  fundingAsset: "SOL" | "USDC";
  outputMint: string;
  maxOrderUsd: number;
  dailySpendCapUsd: number;
  maxBasisBps: number;
  scriptSha256: string;
  programId?: string;
}): Promise<string | null> {
  try {
    const rpcUrl = process.env.SOLANA_RPC_URL ?? "https://api.mainnet-beta.solana.com";
    const connection = new Connection(rpcUrl, "confirmed");
    const { blockhash } = await connection.getLatestBlockhash("confirmed");
    const solUsd = params.fundingAsset === "SOL" ? await fetchSolUsdSpotPrice() : 1;
    const allowanceBaseUnits =
      params.fundingAsset === "SOL"
        ? BigInt(Math.max(1, Math.round((params.dailySpendCapUsd / solUsd) * 1e9)))
        : BigInt(Math.max(1, Math.round(params.dailySpendCapUsd * 1e6)));

    const built = buildOwnerSetupTransaction({
      owner: new PublicKey(params.ownerWallet),
      policyId: params.policyId,
      delegate: new PublicKey(params.delegatePubkey),
      oracleSigner: new PublicKey(params.oraclePubkey),
      fundingAsset: params.fundingAsset,
      outputMint: new PublicKey(params.outputMint),
      maxOrderUsdE6: BigInt(Math.round(params.maxOrderUsd * 1_000_000)),
      dailySpendCapUsdE6: BigInt(Math.round(params.dailySpendCapUsd * 1_000_000)),
      maxBasisBps: params.maxBasisBps,
      maxAttestationAgeSec: 60,
      scriptSha256: sha256HexToBytes(params.scriptSha256),
      allowanceBaseUnits,
      initialWrapSolLamports:
        params.fundingAsset === "SOL" ? allowanceBaseUnits : undefined,
      recentBlockhash: blockhash,
      programId: getFirewallProgramId(params.programId),
    });

    return Buffer.from(built.transaction.serialize()).toString("base64");
  } catch {
    return null;
  }
}

export async function buildUnsignedBotRevokeTxBase64(params: {
  ownerWallet: string;
  policyPda: string;
  programId?: string;
}): Promise<string | null> {
  try {
    const rpcUrl = process.env.SOLANA_RPC_URL ?? "https://api.mainnet-beta.solana.com";
    const connection = new Connection(rpcUrl, "confirmed");
    const { blockhash } = await connection.getLatestBlockhash("confirmed");
    const ownerPk = new PublicKey(params.ownerWallet);
    const ix = buildRevokePolicyInstruction({
      owner: ownerPk,
      policyPda: new PublicKey(params.policyPda),
      programId: getFirewallProgramId(params.programId),
    });
    const msg = new TransactionMessage({
      payerKey: ownerPk,
      recentBlockhash: blockhash,
      instructions: [ix],
    }).compileToV0Message();
    const tx = new VersionedTransaction(msg);
    return Buffer.from(tx.serialize()).toString("base64");
  } catch {
    return null;
  }
}
