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
  SPL_TOKEN_2022_PROGRAM_ID,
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
import type { PineExecutionResult } from "../pine/types.js";
import type { BotExecutionRecord, BotExecutionSignal, BotTradeDirection, LiveBotRecord } from "./types.js";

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

const FIREWALL_ERROR_MESSAGES: Record<string, string> = {
  "0x1770": "Onchain policy is paused or revoked by the owner.",
  "0x1771": "Worker execution wallet is not the authorized delegate on this Policy PDA.",
  "0x1772": "Input mint is not allowlisted on this Policy PDA — redeploy bot to enable two-way BUY & SELL.",
  "0x1773": "Output mint is not allowlisted on this Policy PDA — redeploy bot to enable two-way BUY & SELL.",
  "0x1774": "Encrypted Pine script SHA-256 does not match the onchain Policy PDA.",
  "0x1777": "Signed CoinGecko price attestation is missing or invalid.",
  "0x1778": "Signed CoinGecko price attestation expired before confirmation — retry on next bar.",
  "0x1779": "Order USD value exceeds the onchain per-order cap.",
  "0x177a": "Onchain 24h daily spend cap reached on Policy PDA.",
  "0x177b": "Implied execution price exceeded the onchain basis spread cap.",
  "0x1781": "Owner token account is missing or mismatched for this Policy PDA.",
  "0x1782": "Token account delegate points to a newer bot — pause or revoke this older bot.",
  "0x1783": "Swap output slipped below minimum threshold during simulation — will retry on next bar.",
  "0xbc4": "Policy PDA is still confirming on Solana — will retry automatically on the next tick.",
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
  const fwMatch = combined.match(
    /Program CepDtkCzjkvJxqYqU4djbYaUG3auV8gdwjAWeZWSuwL4 failed: custom program error: (0x[0-9a-f]+)/i
  );
  if (fwMatch) {
    const code = fwMatch[1].toLowerCase();
    const msg = FIREWALL_ERROR_MESSAGES[code];
    if (msg) return msg;
    return `Onchain firewall rejected swap (${code}).`;
  }
  if (/PolicyNotTokenDelegate|custom program error: 0x1782/i.test(combined)) {
    return FIREWALL_ERROR_MESSAGES["0x1782"]!;
  }
  if (/PostBalanceInvariantFailed|custom program error: 0x1783/i.test(combined)) {
    return FIREWALL_ERROR_MESSAGES["0x1783"]!;
  }
  if (/BasisSpreadExceeded|custom program error: 0x177b/i.test(combined)) {
    return FIREWALL_ERROR_MESSAGES["0x177b"]!;
  }
  if (/DailySpendCapExceeded|custom program error: 0x177a/i.test(combined)) {
    return FIREWALL_ERROR_MESSAGES["0x177a"]!;
  }
  if (
    /Program (TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA|TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb) failed: custom program error: 0x1|Error: insufficient funds|OwnerMismatch|InvalidDelegate/i.test(
      combined
    )
  ) {
    return "Insufficient delegated token balance or allowance on Policy PDA.";
  }
  if (/Blockhash not found|block height exceeded/i.test(combined)) {
    return "Solana blockhash expired before confirmation — will retry on the next tick.";
  }
  if (/decoded data too large|encoding overruns|VersionedTransaction.*too large/i.test(combined)) {
    return "Swap route exceeded Solana's 1,232-byte transaction limit — will retry with a compact route.";
  }
  if (/AlreadyProcessed|AccountInUse/i.test(combined)) {
    return "Concurrent tick overlapped an in-flight swap — skipped duplicate execution.";
  }
  const simMatch = rawMsg.match(/Transaction simulation failed:\s*([^\n.]+)/i);
  if (simMatch) {
    return `Onchain swap simulation failed: ${simMatch[1].trim()}.`;
  }
  return "Onchain swap simulation failed — check worker logs for details.";
}

function isFirewallPolicyBlockReason(reason: string): boolean {
  return /spend cap|basis spread|allowlist|paused or revoked|newer bot|Insufficient delegated|firewall rejected|not configured for two-way|single-order cap/i.test(
    reason
  );
}

/**
 * Resolves the active trading signal (BUY, SELL, or NONE) from the latest Pine Script backtest evaluation.
 * Supports full two-way strategies:
 * - Open long position -> BUY
 * - Open short position -> SELL
 * - Long position just closed on the latest bar window -> SELL
 * - Forced manual tick with no explicit exit -> BUY
 */
export function resolveBotSignalFromBacktest(
  evalRes: Pick<PineExecutionResult, "openPosition" | "trades">,
  latestBarTime: number,
  timeframe: LiveBotRecord["timeframe"],
  force = false
): BotExecutionSignal {
  const barSec =
    timeframe === "5m" ? 300 : timeframe === "15m" ? 900 : timeframe === "1h" ? 3600 : 86400;
  const recentWindowSec = Math.max(barSec * 2, 600);
  const lastTrade = evalRes.trades.length > 0 ? evalRes.trades[evalRes.trades.length - 1]! : null;

  if (evalRes.openPosition) {
    if (evalRes.openPosition.size < 0) return "SELL";
    if (evalRes.openPosition.size > 0) return "BUY";
  }

  if (lastTrade) {
    if (
      lastTrade.direction === "long" &&
      lastTrade.exitTime >= latestBarTime - recentWindowSec
    ) {
      return "SELL";
    }
    if (lastTrade.entryTime >= latestBarTime - recentWindowSec) {
      return lastTrade.direction === "short" ? "SELL" : "BUY";
    }
  }

  return force ? "BUY" : "NONE";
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

async function confirmTransactionReliably(
  connection: Connection,
  rawTx: Uint8Array,
  signature: string,
  timeoutMs = 60_000
): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  let pollCount = 0;

  while (Date.now() < deadline) {
    try {
      const statuses = await connection.getSignatureStatuses([signature], {
        searchTransactionHistory: true,
      });
      const status = statuses.value[0];
      if (status) {
        if (status.err) {
          throw new Error(
            `Transaction ${signature} failed onchain: ${JSON.stringify(status.err)}`
          );
        }
        if (
          status.confirmationStatus === "confirmed" ||
          status.confirmationStatus === "finalized"
        ) {
          return;
        }
      }
    } catch (pollErr) {
      if (pollErr instanceof Error && pollErr.message.includes("failed onchain:")) {
        throw pollErr;
      }
      // Transient RPC poll error — keep polling until deadline
    }

    pollCount += 1;
    // Re-broadcast every ~6s (every 3rd 2s poll) to survive Solana mainnet leader/QUIC drops
    if (pollCount % 3 === 0) {
      await connection
        .sendRawTransaction(rawTx, { skipPreflight: true, maxRetries: 0 })
        .catch(() => {});
    }

    await new Promise((resolve) => setTimeout(resolve, 2_000));
  }

  // Final status check before giving up
  const finalCheck = await connection
    .getSignatureStatuses([signature], { searchTransactionHistory: true })
    .catch(() => null);
  const finalStatus = finalCheck?.value[0];
  if (
    finalStatus &&
    !finalStatus.err &&
    (finalStatus.confirmationStatus === "confirmed" ||
      finalStatus.confirmationStatus === "finalized")
  ) {
    return;
  }
  if (finalStatus?.err) {
    throw new Error(
      `Transaction ${signature} failed onchain: ${JSON.stringify(finalStatus.err)}`
    );
  }
  throw new Error(
    `TransactionExpiredTimeoutError: Transaction ${signature} was not confirmed in ${Math.round(timeoutMs / 1000)}s.`
  );
}

const inFlightBotIds = new Set<string>();

export async function executeBotTick(
  botId: string,
  options: { force?: boolean; storePath?: string } = {}
): Promise<BotExecutionRecord> {
  const bot = getBotById(botId, options.storePath);
  if (!bot) {
    throw new Error("Bot not found.");
  }

  const nowIso = new Date().toISOString();
  const defaultIsSell = bot.tradeDirection === "SELL";
  const makeRecord = (
    partial: Partial<BotExecutionRecord> & Pick<BotExecutionRecord, "status" | "reason">
  ): BotExecutionRecord => ({
    id: `exec_${randomUUID().slice(0, 10)}`,
    executedAt: nowIso,
    mode: bot.executionMode,
    signal: defaultIsSell ? "SELL" : "BUY",
    fundingAsset: bot.fundingAsset,
    inputMint: defaultIsSell ? bot.outputMint : bot.inputMint,
    outputMint: defaultIsSell ? bot.inputMint : bot.outputMint,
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

  // Hardcoded initial post-deploy delay (25s) and setupSignature guard so scheduled worker ticks
  // never fire while the user is still signing in their wallet or before the Policy PDA finalizes on Solana.
  const INITIAL_POST_DEPLOY_DELAY_MS = 25_000;
  if (!options.force && bot.executionMode === "LIVE") {
    if (!bot.setupSignature) {
      return makeRecord({
        status: "SKIPPED",
        reason: "Waiting for owner wallet Policy PDA setup signature before first tick.",
      });
    }
    const isInitialTick = bot.executions.length === 0 && !bot.lastEvaluatedAt;
    const anchorMs = Math.max(
      Date.parse(bot.createdAt) || 0,
      Date.parse(bot.updatedAt) || 0
    );
    if (isInitialTick && anchorMs > 0 && Date.now() - anchorMs < INITIAL_POST_DEPLOY_DELAY_MS) {
      return makeRecord({
        status: "SKIPPED",
        reason: "Waiting 25s post-deploy confirmation buffer before initial live swap.",
      });
    }
  }

  if (inFlightBotIds.has(bot.id)) {
    return makeRecord({
      status: "SKIPPED",
      reason: "Previous execution tick is still confirming on Solana.",
    });
  }

  const customFreqSec =
    typeof bot.frequencySec === "number" && Number.isFinite(bot.frequencySec) && bot.frequencySec > 0
      ? bot.frequencySec
      : null;

  if (!options.force && customFreqSec !== null) {
    const lastEvalMs = bot.lastEvaluatedAt ? new Date(bot.lastEvaluatedAt).getTime() : 0;
    if (lastEvalMs > 0 && Date.now() - lastEvalMs < customFreqSec * 1000) {
      return makeRecord({
        status: "SKIPPED",
        reason: `Waiting for next ${customFreqSec}s scheduled interval.`,
      });
    }
  }

  inFlightBotIds.add(bot.id);
  try {

  const todayUtcDay = nowIso.slice(0, 10);
  const lastEvalDay = bot.lastEvaluatedAt ? bot.lastEvaluatedAt.slice(0, 10) : null;
  const effectiveDailySpent = lastEvalDay && lastEvalDay !== todayUtcDay ? 0 : bot.dailySpentUsd;
  const latestExec = bot.executions[0] ?? null;
  const isDuplicateScheduledBlock = (reason: string): boolean => {
    if (options.force || !latestExec || (latestExec.status !== "BLOCKED" && latestExec.status !== "FAILED")) return false;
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
    updateBotStatus(bot.id, { lastEvaluatedAt: nowIso }, options.storePath);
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

  if (!options.force && customFreqSec === null && bot.lastBarTimeSec && latestBarTime > 0 && latestBarTime <= bot.lastBarTimeSec) {
    return makeRecord({
      status: "SKIPPED",
      basisBps: absBasisBps,
      reason: "Waiting for next candle close before evaluating again.",
    });
  }

  const directionMode: BotTradeDirection = bot.tradeDirection ?? "AUTO";
  const resolvedSignal: BotExecutionSignal =
    directionMode === "BUY"
      ? "BUY"
      : directionMode === "SELL"
      ? "SELL"
      : resolveBotSignalFromBacktest(
          evalRes,
          latestBarTime,
          bot.timeframe,
          Boolean(options.force)
        );

  if (resolvedSignal === "NONE") {
    const rec = makeRecord({
      status: "SKIPPED",
      signal: "NONE",
      basisBps: absBasisBps,
      reason: "No new entry or exit signal on latest closed bar.",
    });
    updateBotStatus(bot.id, { lastEvaluatedAt: nowIso, lastBarTimeSec: latestBarTime }, options.storePath);
    return rec;
  }

  const isSell = resolvedSignal === "SELL";

  // 4. Compute input/output mints, decimals, spot prices, and base units for BUY or SELL
  const fundingUsdPrice = bot.fundingAsset === "SOL" ? await fetchSolUsdSpotPrice() : 1;
  const equitySpotUsd =
    basis.globalRefPriceUsd > 0
      ? basis.globalRefPriceUsd
      : basis.solanaPoolPriceUsd > 0
      ? basis.solanaPoolPriceUsd
      : 100;
  const fundingDecimals = bot.fundingAsset === "SOL" ? 9 : 6;
  const equityDecimals = 8;

  const swapInputMint = isSell ? bot.outputMint : bot.inputMint;
  const swapOutputMint = isSell ? bot.inputMint : bot.outputMint;
  const inputDecimals = isSell ? equityDecimals : fundingDecimals;
  const outputDecimals = isSell ? fundingDecimals : equityDecimals;
  const inputUsdPriceE6 = BigInt(Math.round((isSell ? equitySpotUsd : fundingUsdPrice) * 1_000_000));
  const outputUsdPriceE6 = BigInt(Math.round((isSell ? fundingUsdPrice : equitySpotUsd) * 1_000_000));

  let effectiveOrderUsd = bot.orderUsd;
  let inputAmountUi = isSell
    ? effectiveOrderUsd / equitySpotUsd
    : bot.fundingAsset === "SOL"
    ? effectiveOrderUsd / fundingUsdPrice
    : effectiveOrderUsd;
  let inputAmountBase = BigInt(
    Math.max(1, Math.round(inputAmountUi * Math.pow(10, inputDecimals)))
  );

  // 5. Live connection & pre-quote wallet balance check for SELL signals
  const liveEnabled =
    process.env.TEMPER_LIVE_EXECUTION === "true" && bot.executionMode === "LIVE";
  const delegateKeypair = loadOptionalKeypair("EXECUTION_WALLET_SECRET_KEY");
  const rpcUrl = process.env.SOLANA_RPC_URL ?? "https://api.mainnet-beta.solana.com";
  const connection = liveEnabled && delegateKeypair ? new Connection(rpcUrl, "confirmed") : null;
  const ownerPk = new PublicKey(bot.ownerWallet);
  const inputMintPk = new PublicKey(swapInputMint);
  const outputMintPk = new PublicKey(swapOutputMint);
  let inputTokenProgramId = SPL_TOKEN_PROGRAM_ID;
  let outputTokenProgramId = SPL_TOKEN_PROGRAM_ID;

  if (connection) {
    const [inputMintInfo, outputMintInfo] = await Promise.all([
      connection.getAccountInfo(inputMintPk, "confirmed"),
      connection.getAccountInfo(outputMintPk, "confirmed"),
    ]);
    inputTokenProgramId = inputMintInfo?.owner ?? SPL_TOKEN_PROGRAM_ID;
    outputTokenProgramId = outputMintInfo?.owner ?? SPL_TOKEN_PROGRAM_ID;

    const ownerInputAtaPre = deriveAssociatedTokenAddress(ownerPk, inputMintPk, inputTokenProgramId);
    if (isSell) {
      const bal = await connection.getTokenAccountBalance(ownerInputAtaPre, "confirmed").catch(() => null);
      const availableBase = bal?.value?.amount ? BigInt(bal.value.amount) : 0n;
      if (availableBase <= 0n) {
        const rec = makeRecord({
          mode: "LIVE",
          status: "SKIPPED",
          signal: "SELL",
          inputMint: swapInputMint,
          outputMint: swapOutputMint,
          basisBps: absBasisBps,
          reason: `Sell signal received, but wallet holds 0 ${bot.ticker} to sell.`,
        });
        updateBotStatus(bot.id, { lastEvaluatedAt: nowIso, lastBarTimeSec: latestBarTime }, options.storePath);
        return rec;
      }
      if (availableBase < inputAmountBase) {
        inputAmountBase = availableBase;
        inputAmountUi = Number(availableBase) / Math.pow(10, inputDecimals);
        effectiveOrderUsd = Number((inputAmountUi * equitySpotUsd).toFixed(2));
      }
    } else {
      const parsedAcc = await connection.getParsedAccountInfo(ownerInputAtaPre, "confirmed").catch(() => null);
      const parsedInfo =
        parsedAcc?.value?.data &&
        typeof parsedAcc.value.data === "object" &&
        "parsed" in parsedAcc.value.data
          ? (parsedAcc.value.data as {
              parsed?: {
                info?: {
                  tokenAmount?: { amount?: string };
                  delegate?: string;
                  delegatedAmount?: { amount?: string };
                };
              };
            }).parsed?.info
          : undefined;
      if (parsedInfo) {
        const availableBase = parsedInfo.tokenAmount?.amount
          ? BigInt(parsedInfo.tokenAmount.amount)
          : 0n;
        const delegateMatches = parsedInfo.delegate === bot.policyPda;
        const delegatedBase =
          delegateMatches && parsedInfo.delegatedAmount?.amount
            ? BigInt(parsedInfo.delegatedAmount.amount)
            : availableBase;
        const spendableBase = availableBase < delegatedBase ? availableBase : delegatedBase;
        if (spendableBase < inputAmountBase) {
          const spendableUi = Number(spendableBase) / Math.pow(10, inputDecimals);
          const spendableUsd = spendableUi * fundingUsdPrice;
          const minPartialUsd = Math.max(0.1, bot.orderUsd * 0.5);
          if (spendableBase > 0n && spendableUsd >= minPartialUsd) {
            // Remaining WSOL/USDC balance or allowance is slightly shy due to SOL price drift —
            // cap this final fill cleanly instead of failing with Jupiter 0x1788 InsufficientFunds.
            inputAmountBase = spendableBase;
            inputAmountUi = spendableUi;
            effectiveOrderUsd = Number(spendableUsd.toFixed(2));
          } else {
            const assetHint =
              bot.fundingAsset === "SOL"
                ? `Wrapped SOL (WSOL) balance or delegated allowance ($${spendableUsd.toFixed(2)}) is below the $${bot.orderUsd.toFixed(2)} order size — native SOL must be wrapped in WSOL for automated swaps.`
                : `USDC balance or delegated allowance ($${spendableUsd.toFixed(2)}) is below the $${bot.orderUsd.toFixed(2)} order size.`;
            const rec = makeRecord({
              mode: "LIVE",
              status: "BLOCKED",
              signal: "BUY",
              inputMint: swapInputMint,
              outputMint: swapOutputMint,
              orderUsd: effectiveOrderUsd,
              basisBps: absBasisBps,
              reason: assetHint,
            });
            updateBotStatus(bot.id, { lastEvaluatedAt: nowIso }, options.storePath);
            if (!isDuplicateScheduledBlock(assetHint)) {
              appendBotExecution(bot.id, rec, options.storePath);
            }
            return rec;
          }
        }
      }
    }
  }

  // 6. Fetch Jupiter Swap V1 quote (falls back to spot estimate in offline paper mode)
  let quote: Awaited<ReturnType<typeof fetchJupiterQuote>> | null = null;
  let estimatedOutputUi = isSell
    ? (inputAmountUi * equitySpotUsd) / fundingUsdPrice
    : effectiveOrderUsd / equitySpotUsd;
  // Exclude closed-source prop AMMs (e.g. GoonFi V2) that reject PDA/delegated CPI signers
  // with "Invalid account owner"; prefer direct single-hop standard AMMs first.
  const CPI_SAFE_DEXES = "Whirlpool,Raydium CLMM,Meteora DLMM,Raydium,Orca V2,Raydium CP";
  // Keep Jupiter slippage strictly below the onchain maxBasisBps cap so
  // quote.otherAmountThreshold does not push implied execution price past BasisSpreadExceeded (0x177b).
  const quoteSlippageBps = Math.min(35, Math.max(15, Math.floor(bot.maxBasisBps * 0.4)));
  try {
    try {
      quote = await fetchJupiterQuote({
        inputMint: swapInputMint,
        outputMint: swapOutputMint,
        amountBaseUnits: Number(inputAmountBase),
        slippageBps: quoteSlippageBps,
        maxAccounts: 24,
        dexes: CPI_SAFE_DEXES,
        onlyDirectRoutes: true,
        instructionVersion: "V1",
      });
    } catch {
      quote = await fetchJupiterQuote({
        inputMint: swapInputMint,
        outputMint: swapOutputMint,
        amountBaseUnits: Number(inputAmountBase),
        slippageBps: quoteSlippageBps,
        maxAccounts: 24,
        dexes: CPI_SAFE_DEXES,
        instructionVersion: "V1",
      });
    }
    estimatedOutputUi = Number(quote.outAmount) / Math.pow(10, outputDecimals);
  } catch {
    quote = null;
  }

  if (liveEnabled && delegateKeypair && !quote) {
    const rec = makeRecord({
      mode: "LIVE",
      status: "BLOCKED",
      signal: resolvedSignal,
      inputMint: swapInputMint,
      outputMint: swapOutputMint,
      orderUsd: effectiveOrderUsd,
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
      signal: resolvedSignal,
      inputMint: swapInputMint,
      outputMint: swapOutputMint,
      orderUsd: effectiveOrderUsd,
      basisBps: absBasisBps,
      reason: "Worker execution wallet is not configured on the server.",
    });
    updateBotStatus(bot.id, { lastEvaluatedAt: nowIso }, options.storePath);
    appendBotExecution(bot.id, rec, options.storePath);
    return rec;
  }

  // 7. Live atomic execution path: Ed25519 CoinGecko Attestation + temper_firewall + Jupiter Swap
  if (liveEnabled && delegateKeypair && connection && quote) {
    try {
      const oracleKeypair =
        loadOptionalKeypair("TEMPER_ORACLE_SECRET_KEY") ?? delegateKeypair;
      const policyPda = new PublicKey(bot.policyPda);
      // Wait briefly if a brand-new Policy PDA transaction is still propagating across RPC nodes (avoids immediate 0xbc4)
      let pdaInfo = await connection.getAccountInfo(policyPda, "confirmed").catch(() => null);
      if (!pdaInfo) {
        await new Promise((r) => setTimeout(r, 2_000));
        pdaInfo = await connection.getAccountInfo(policyPda, "confirmed").catch(() => null);
      }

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

      const ownerInputAta = deriveAssociatedTokenAddress(ownerPk, inputMintPk, inputTokenProgramId);
      const ownerOutputAta = deriveAssociatedTokenAddress(ownerPk, outputMintPk, outputTokenProgramId);
      const outputAtaInfo = await connection.getAccountInfo(ownerOutputAta, "confirmed").catch(() => null);
      const preSwapSetupInstructions = outputAtaInfo
        ? []
        : [
            buildCreateAtaIdempotentInstruction({
              payer: delegateKeypair.publicKey,
              owner: ownerPk,
              mint: outputMintPk,
              tokenProgramId: outputTokenProgramId,
            }).instruction,
          ];

      const swapIxs = await fetchJupiterSwapInstructions({
        quoteResponse: quote,
        userPublicKey: policyPda.toBase58(),
        useSharedAccounts: true,
        wrapAndUnwrapSol: false,
      });

      // Use Jupiter's slippage-adjusted otherAmountThreshold as min_output_amount so
      // 1-lamport AMM ticks don't trip PostBalanceInvariantFailed (0x1783), while clamping
      // above the onchain BasisSpreadExceeded (0x177b) floor with a 5 bps cushion.
      const rawOut = BigInt(quote.outAmount);
      const rawThreshold = quote.otherAmountThreshold ? BigInt(quote.otherAmountThreshold) : rawOut;
      let minOutputAmountBase = rawThreshold > 0n && rawThreshold <= rawOut ? rawThreshold : rawOut;
      const inScale = 10n ** BigInt(inputDecimals);
      const outScale = 10n ** BigInt(outputDecimals);
      const spendUsdE6 = (inputAmountBase * inputUsdPriceE6) / inScale;
      const safeBasisBps = BigInt(Math.max(1, bot.maxBasisBps - 5));
      const maxExecPriceE6 = (outputUsdPriceE6 * (10_000n + safeBasisBps)) / 10_000n;
      if (spendUsdE6 > 0n && maxExecPriceE6 > 0n) {
        const basisSafeFloor = (spendUsdE6 * outScale + maxExecPriceE6 - 1n) / maxExecPriceE6;
        if (basisSafeFloor > minOutputAmountBase && basisSafeFloor <= rawOut) {
          minOutputAmountBase = basisSafeFloor;
        }
      }

      const guardedSwapIx = buildExecuteGuardedSwapInstruction({
        delegate: delegateKeypair.publicKey,
        policyPda,
        ownerInputAta,
        ownerOutputAta,
        inputMint: inputMintPk,
        outputMint: outputMintPk,
        inputAmountBase,
        inputDecimals,
        expectedOutputAmountBase: minOutputAmountBase,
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
        preSwapSetupInstructions,
        swapInstructions: swapIxs,
        receipt: null,
      });

      tx.sign([delegateKeypair]);
      const rawTx = tx.serialize();
      const sig = await connection.sendRawTransaction(rawTx, {
        skipPreflight: false,
        maxRetries: 3,
      });
      await confirmTransactionReliably(connection, rawTx, sig, 60_000);

      const routeLabel = isSell
        ? `${bot.ticker} -> ${bot.fundingAsset} sell`
        : `${bot.fundingAsset} -> ${bot.ticker} buy`;
      const rec = makeRecord({
        mode: "LIVE",
        status: "EXECUTED",
        signal: resolvedSignal,
        inputMint: swapInputMint,
        outputMint: swapOutputMint,
        orderUsd: effectiveOrderUsd,
        inputAmountUi: Number(inputAmountUi.toFixed(6)),
        estimatedOutputUi: Number(estimatedOutputUi.toFixed(6)),
        basisBps: absBasisBps,
        signature: sig,
        explorerUrl: `https://solscan.io/tx/${sig}`,
        reason: `Atomic ${routeLabel} verified onchain by temper_firewall.`,
      });
      updateBotStatus(bot.id, { lastEvaluatedAt: nowIso, lastBarTimeSec: latestBarTime }, options.storePath);
      appendBotExecution(bot.id, rec, options.storePath);
      return rec;
    } catch (liveErr) {
      const friendlyReason = classifyLiveSwapError(liveErr, delegateKeypair.publicKey.toBase58());
      console.error(`[${new Date().toISOString()}] [temper-worker] Live swap failed for bot ${bot.id}:`, liveErr);
      const failRec = makeRecord({
        mode: "LIVE",
        status: isFirewallPolicyBlockReason(friendlyReason) ? "BLOCKED" : "FAILED",
        signal: resolvedSignal,
        inputMint: swapInputMint,
        outputMint: swapOutputMint,
        orderUsd: effectiveOrderUsd,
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

  // 8. Paper / Shadow simulated execution receipt
  const simRoute = isSell
    ? `${bot.ticker} -> ${bot.fundingAsset} sell`
    : `${bot.fundingAsset} -> ${bot.ticker} buy`;
  const simRec = makeRecord({
    mode: "PAPER",
    status: "SIMULATED",
    signal: resolvedSignal,
    inputMint: swapInputMint,
    outputMint: swapOutputMint,
    orderUsd: effectiveOrderUsd,
    inputAmountUi: Number(inputAmountUi.toFixed(6)),
    estimatedOutputUi: Number(estimatedOutputUi.toFixed(6)),
    basisBps: absBasisBps,
    reason: `Simulated ${simRoute} fill within ±${bot.maxBasisBps} bps CoinGecko attestation.`,
  });
  updateBotStatus(bot.id, { lastEvaluatedAt: nowIso, lastBarTimeSec: latestBarTime }, options.storePath);
  appendBotExecution(bot.id, simRec, options.storePath);
  return simRec;
  } finally {
    inFlightBotIds.delete(bot.id);
  }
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
      console.error(`[${new Date().toISOString()}] [temper-worker] Bot ${bot.id} tick failed:`, err);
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
          status: "FAILED",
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

function formatSetupSimulationError(
  err: unknown,
  logs: string[] | null | undefined,
  fundingAsset: "SOL" | "USDC"
): string {
  const joined = (logs ?? []).join(" | ");
  const errStr = typeof err === "string" ? err : JSON.stringify(err ?? "");
  const combined = `${errStr} ${joined}`.toLowerCase();

  if (
    combined.includes("insufficient lamports") ||
    combined.includes("insufficient funds for rent") ||
    combined.includes("insufficientfundsforrent") ||
    combined.includes('"custom":1') ||
    combined.includes("custom program error: 0x1")
  ) {
    return fundingAsset === "SOL"
      ? "Insufficient SOL balance for Policy PDA rent, WSOL wrap, and network fees. Keep at least 0.01 SOL plus your 24h cap in your wallet."
      : "Insufficient SOL balance for Policy PDA & token account rent (~0.005 SOL required to initialize a new equity policy).";
  }
  if (combined.includes("account already in use") || combined.includes("already in use")) {
    return "Policy PDA address collision — please retry deployment.";
  }
  if (combined.includes("incorrectprogramid") || combined.includes("illegal owner")) {
    return "Token program mismatch for this equity mint — please retry deployment.";
  }
  return "Onchain Policy PDA setup simulation failed. Verify your wallet has enough SOL for account rent (~0.005 SOL) and try again.";
}

export async function buildAndSimulateBotSetupTx(params: {
  ownerWallet: string;
  policyId: bigint;
  delegatePubkey: string;
  oraclePubkey: string;
  fundingAsset: "SOL" | "USDC";
  outputMint: string;
  tradeDirection?: BotTradeDirection;
  maxOrderUsd: number;
  dailySpendCapUsd: number;
  maxBasisBps: number;
  scriptSha256: string;
  programId?: string;
}): Promise<{ transaction: string | null; simulationError: string | null }> {
  try {
    const rpcUrl = process.env.SOLANA_RPC_URL ?? "https://api.mainnet-beta.solana.com";
    const connection = new Connection(rpcUrl, "confirmed");
    const { blockhash } = await connection.getLatestBlockhash("confirmed");
    const isSellOnly = params.tradeDirection === "SELL";
    const isBuyOnly = params.tradeDirection === "BUY";
    const solUsd = !isSellOnly && params.fundingAsset === "SOL" ? await fetchSolUsdSpotPrice() : 1;
    const allowanceBaseUnits = isSellOnly
      ? 0n
      : params.fundingAsset === "SOL"
      ? BigInt(Math.max(1, Math.round(((params.dailySpendCapUsd * 1.03) / solUsd) * 1e9)))
      : BigInt(Math.max(1, Math.round(params.dailySpendCapUsd * 1e6)));

    const outputMintPk = new PublicKey(params.outputMint);
    let outputMintInfo = await connection
      .getAccountInfo(outputMintPk, "confirmed")
      .catch(() => null);
    if (!outputMintInfo) {
      outputMintInfo = await connection
        .getAccountInfo(outputMintPk, "confirmed")
        .catch(() => null);
    }
    // Curated xStocks/PreStocks/Backpack equities are Token-2022; prefer Token-2022 if RPC transiently returns null
    const outputTokenProgramId = outputMintInfo?.owner ?? SPL_TOKEN_2022_PROGRAM_ID;

    // Only attach equity ATA sell delegation when the bot can execute SELL swaps (AUTO or SELL)
    const sellAllowanceBaseUnits = isBuyOnly
      ? 0n
      : BigInt(Math.max(10_000_000, Math.round((params.dailySpendCapUsd / 10) * 1e8)));

    const built = buildOwnerSetupTransaction({
      owner: new PublicKey(params.ownerWallet),
      policyId: params.policyId,
      delegate: new PublicKey(params.delegatePubkey),
      oracleSigner: new PublicKey(params.oraclePubkey),
      fundingAsset: params.fundingAsset,
      outputMint: outputMintPk,
      outputTokenProgramId,
      maxOrderUsdE6: BigInt(Math.round(params.maxOrderUsd * 1_000_000)),
      dailySpendCapUsdE6: BigInt(Math.round(params.dailySpendCapUsd * 1_000_000)),
      maxBasisBps: params.maxBasisBps,
      maxAttestationAgeSec: 60,
      scriptSha256: sha256HexToBytes(params.scriptSha256),
      allowanceBaseUnits,
      sellAllowanceBaseUnits,
      initialWrapSolLamports:
        !isSellOnly && params.fundingAsset === "SOL" ? allowanceBaseUnits : undefined,
      recentBlockhash: blockhash,
      programId: getFirewallProgramId(params.programId),
    });

    // Pre-simulate onchain (sigVerify: false) so broken/underfunded setups fail fast with an exact reason
    try {
      const sim = await connection.simulateTransaction(built.transaction, { sigVerify: false });
      if (sim.value.err) {
        console.error(
          `[${new Date().toISOString()}] [temper-setup] Owner setup simulation failed for ${params.ownerWallet}:`,
          JSON.stringify(sim.value.err),
          sim.value.logs ?? []
        );
        return {
          transaction: null,
          simulationError: formatSetupSimulationError(
            sim.value.err,
            sim.value.logs,
            params.fundingAsset
          ),
        };
      }
    } catch (simErr) {
      // If RPC simulation endpoint transiently errors, log and still return the unsigned tx for wallet simulation
      console.warn(
        `[${new Date().toISOString()}] [temper-setup] Pre-simulation RPC check skipped:`,
        simErr instanceof Error ? simErr.message : String(simErr)
      );
    }

    return {
      transaction: Buffer.from(built.transaction.serialize()).toString("base64"),
      simulationError: null,
    };
  } catch (err) {
    console.error(
      `[${new Date().toISOString()}] [temper-setup] Failed to build owner setup tx:`,
      err instanceof Error ? err.message : String(err)
    );
    return {
      transaction: null,
      simulationError: "Unable to prepare Policy PDA setup transaction on Solana right now. Please try again.",
    };
  }
}

export async function buildUnsignedBotSetupTxBase64(params: {
  ownerWallet: string;
  policyId: bigint;
  delegatePubkey: string;
  oraclePubkey: string;
  fundingAsset: "SOL" | "USDC";
  outputMint: string;
  tradeDirection?: BotTradeDirection;
  maxOrderUsd: number;
  dailySpendCapUsd: number;
  maxBasisBps: number;
  scriptSha256: string;
  programId?: string;
}): Promise<string | null> {
  const res = await buildAndSimulateBotSetupTx(params);
  return res.transaction;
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
