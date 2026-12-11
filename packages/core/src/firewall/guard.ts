import { randomUUID } from "node:crypto";
import { planAutoTwap } from "../clmm/depth.js";
import type { ClmmDepthLadder } from "../clmm/types.js";
import { verifyGatePass } from "../gate/evaluator.js";
import type { GatePass } from "../gate/types.js";
import type {
  BlockedTradeRecord,
  FirewallBlockReason,
  FirewallDecision,
  LiveMarketSnapshot,
  RiskPolicy,
  TradeSignal,
} from "./types.js";

export const USDC_MINT = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
export const WSOL_MINT = "So11111111111111111111111111111111111111112";

// Allowlisted Backed/Kraken xStocks mints + USDC + wSOL
export const ALLOWLISTED_XSTOCKS_MINTS: Record<string, string> = {
  USDC: USDC_MINT,
  SOL: WSOL_MINT,
  NVDAx: "Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh",
  CRCLx: "XsueG8BtpquVJX9LVLLEGuViXUungE6WmK5YZ3p3bd1",
  TSLAx: "XsDoVfqeBukxuZHWhdvWHBhgEHjGNst4MLodqsJHzoB",
  QQQx: "Xs8S1uUs1zvS2p7iwtsG3b6fkhpvmwz4GYU3gWAmWHZ",
  SPYx: "XsoCS1TfEyfFhfvj8EtZ528L3CaKBDBRqRapnBbDF2W",
  METAx: "Xsa62P5mvPszXL1krVUnU5ar38bBSVcWAB6fmPCo5Zu",
  COINx: "Xs7ZdzSHLU9ftNJsii5fCeJhoRWSC32SQGzGQtePxNu",
  MSTRx: "XsP7xzNPvEHS1m6qfanPUGjNmdnmsLKEoNAnHjdxxyZ",
  AMZNx: "Xs3eBt7uRfJX8QUs4suhyU8p2M6DoUDrJyWBa8LLZsg",
  AAPLx: "XsbEhLAtcf6HdfpFZ5xEMdqW8nfAvcsP5bdudRLJzJp",
};

// Extended allowlisted tokenized equity mints (Top 15 xStocks + PreStocks)
export const ALLOWLISTED_EXTENDED_EQUITY_MINTS: Record<string, string> = {
  SPCXx: "Xs3oZwbHvqis4NYcf4YKWmEia2eC84wSiVrcYcTqpH8",
  GOOGLx: "XsCPL9dNWBMvFtTmwcCA5v3xWPSMEBCszbQdiLLq6aN",
  GLDx: "Xsv9hRk1z5ystj9MhnA7Lq4vjSsLwzL2nxrwmwtD3re",
  MSFTx: "XspzcW1PRtgf6Wj92HCiZdjzKCyFekVD8P5Ueh3dRMX",
  AVGOx: "XsgSaSvNSqLTtFuyWPBhK9196Xb9Bbdyjj4fH3cPJGo",
  OPENAI: "PreweJYECqtQwBtpxHL171nL2K6umo692gTm7Q3rpgF",
  ANTHROPIC: "Pren1FvFX6J3E4kXhJuCiAD5aDmGEb7qJRncwA8Lkhw",
  NEURALINK: "PrekqLJvJ3qVdXmBGDiexvwUTF4rLFDa6HWS4HJbw9S",
  FIGUREAI: "PreZad18qfPtbxNpMtMuAuX2zVpvkEU8DnJx56faCWd",
  ANDURIL: "PresTj4Yc2bAR197Er7wz4UUKSfqt6FryBEdAriBoQB",
  KALSHI: "PreLWGkkeqG1s4HEfFZSy9moCrJ7btsHuUtfcCeoRua",
  DATABRICKS: "PreDc2cmtrna6MC8z6pYMoQJbbJGAuimCK3AxQ81ZpQ",
  POLYMARKET: "Pre8AREmFPtoJFT8mQSXQLh56cwJmM7CFDRuoGBZiUP",
  OURA: "Pre9atBqkocK1QngFy7Q7zvyQictEFpXdLi6bZ2qnYy",
  SPACEX: "PreANxuXjsy2pvisWWMNB6YaJNzr7681wJJr2rHsfTh",
  XAI: "PreC1KtJ1sBPPqaeeqL6Qb15GTLCYVvyYEwxhdfTwfx",
};

// Top 15 Backpack Securities tokenized equity mints
export const ALLOWLISTED_BACKPACK_MINTS: Record<string, string> = {
  MU: "MUxEsUKSMACyw5fZf68wxf5FLnZVhtU9CwH8uNNGay1",
  SPCX: "SPCXxcqXj6e5dJDVNovHN8744zkbhM2bYudU45BimGb",
  RBLX: "RBLXDGRD64AtRamHMFVcjqne3Ar7NLWtFtYNtsrf1cE",
  AMC: "AMC1qwR9KhiyrQBRPrxnfo4JfMeMZqEBvt5tgTytNNoc",
  META: "METAaH6MMZZgy2CTEJq3QdNi7AFVTV3NxHFBfFgLEDd",
  SQQQ: "SQQQAa3gUxgnqcEsdjPA4RQNQBgB97TnG2hJhk2WaGE",
  TSLA: "TSLAqBbv4CNCnzWFeB7LmydAyEiNMJtve7DYKLpdK4S",
  NVDA: "NVDAVuiB7hwd3m5Wa1JuHNovPaPG6BH1QNztbKFxNjv",
  ICE: "CEQnejxG1FPzMS6UiLbcxNiMKrZM3x6GTZucpJoSeByy",
  DRAM: "DRAMjSWR7HRfJKjRkvQWYL2bcaejaVhuxEcjf4pAY4Cw",
  QQQ: "QQQvDYxG7g11Rr4rnaJqDddmP9ocH74YhE3mDaG37R9",
  QUBT: "QUBTAD8C9bMU9LvmMNgKPhrmBGbHvxpu6vfWQtThxxw",
  GOOGL: "GooGLMvZtJZXHdNZy95RUrAMCCKxV6ghK3qE5ddBgVm5",
  SNDK: "SNDKbwMUQvZhnLnxLduradgLHG5KrPuKwpnrkkGRhfH",
  AMD: "AMD8XwJXgQ9WV45Wyj9yFLejxzf2J6VM1PJY8bJEjeES",
};

export const ALLOWLISTED_ALL_MINTS: Record<string, string> = {
  ...ALLOWLISTED_XSTOCKS_MINTS,
  ...ALLOWLISTED_EXTENDED_EQUITY_MINTS,
  ...ALLOWLISTED_BACKPACK_MINTS,
};

export const DEFAULT_RISK_POLICY: RiskPolicy = {
  maxBasisBps: 75,
  maxSlippageBps: 50,
  minPoolLiquidityUsd: 250_000,
  maxTradeNotionalUsd: 500,
  dailyLossLimitUsd: 250,
  allowlistedMints: Object.values(ALLOWLISTED_ALL_MINTS),
};

function mapGateFailureReason(reason: string | undefined): FirewallBlockReason {
  if (!reason) return "GATE_PASS_MISSING";
  if (/expired/i.test(reason)) return "GATE_PASS_EXPIRED";
  if (/SHA-256/i.test(reason)) return "GATE_PASS_SCRIPT_MISMATCH";
  if (/pool/i.test(reason)) return "GATE_PASS_POOL_MISMATCH";
  if (/thresholds/i.test(reason)) return "GATE_PASS_THRESHOLDS_MISMATCH";
  return "GATE_PASS_MISSING";
}

function buildBlockedRecord(
  signal: TradeSignal,
  market: LiveMarketSnapshot,
  reason: FirewallBlockReason,
  detail: string
): BlockedTradeRecord {
  return {
    id: `blk_${randomUUID()}`,
    timestamp: new Date(market.nowMs ?? Date.now()).toISOString(),
    strategyId: signal.strategyId,
    poolAddress: signal.poolAddress,
    direction: signal.direction,
    notionalUsd: signal.notionalUsd,
    reason,
    detail,
    basisBps: market.basisBps,
    estimatedSlippageBps: market.estimatedSlippageBps,
    savedByFirewall: true,
  };
}

export function evaluateRiskFirewall(
  signal: TradeSignal,
  gatePass: GatePass | null | undefined,
  market: LiveMarketSnapshot,
  ladder: ClmmDepthLadder,
  policyOverrides: Partial<RiskPolicy> = {}
): FirewallDecision {
  const policy: RiskPolicy = {
    ...DEFAULT_RISK_POLICY,
    ...policyOverrides,
  };

  // 1. Cryptographic GATE_PASS verification
  const gateCheck = verifyGatePass(
    gatePass,
    signal.source,
    signal.poolAddress,
    signal.thresholdsFingerprint,
    market.nowMs
  );
  if (!gateCheck.valid) {
    const reason = mapGateFailureReason(gateCheck.reason);
    const detail = gateCheck.reason ?? "Missing or invalid GATE_PASS";
    return {
      allowed: false,
      reason,
      detail,
      blockedRecord: buildBlockedRecord(signal, market, reason, detail),
    };
  }

  // 2. Allowlisted xStocks + USDC/SOL mints only
  const allowedSet = new Set(policy.allowlistedMints);
  if (!allowedSet.has(signal.inputMint) || !allowedSet.has(signal.outputMint)) {
    const detail = `Mint pair (${signal.inputMint} -> ${signal.outputMint}) is not on the allowlisted xStocks/USDC/SOL list.`;
    return {
      allowed: false,
      reason: "MINT_NOT_ALLOWLISTED",
      detail,
      blockedRecord: buildBlockedRecord(signal, market, "MINT_NOT_ALLOWLISTED", detail),
    };
  }

  // 3. Daily loss kill-switch
  if (market.dailyRealizedLossUsd >= policy.dailyLossLimitUsd) {
    const detail = `Daily realized loss ($${market.dailyRealizedLossUsd.toFixed(2)}) reached kill-switch limit ($${policy.dailyLossLimitUsd.toFixed(2)}).`;
    return {
      allowed: false,
      reason: "DAILY_KILL_SWITCH_TRIGGERED",
      detail,
      blockedRecord: buildBlockedRecord(signal, market, "DAILY_KILL_SWITCH_TRIGGERED", detail),
    };
  }

  // 4. Per-trade notional cap
  if (signal.notionalUsd > policy.maxTradeNotionalUsd) {
    const detail = `Order notional ($${signal.notionalUsd.toFixed(2)}) exceeds per-trade cap ($${policy.maxTradeNotionalUsd.toFixed(2)}).`;
    return {
      allowed: false,
      reason: "MAX_NOTIONAL_EXCEEDED",
      detail,
      blockedRecord: buildBlockedRecord(signal, market, "MAX_NOTIONAL_EXCEEDED", detail),
    };
  }

  // 5. Live pool liquidity floor
  if (market.poolLiquidityUsd < policy.minPoolLiquidityUsd) {
    const detail = `Live pool liquidity ($${market.poolLiquidityUsd.toLocaleString()}) is below the $${policy.minPoolLiquidityUsd.toLocaleString()} floor.`;
    return {
      allowed: false,
      reason: "POOL_LIQUIDITY_TOO_LOW",
      detail,
      blockedRecord: buildBlockedRecord(signal, market, "POOL_LIQUIDITY_TOO_LOW", detail),
    };
  }

  // 6. Cross-venue basis spread cap
  if (Math.abs(market.basisBps) > policy.maxBasisBps) {
    const detail = `Cross-venue basis (${market.basisBps >= 0 ? "+" : ""}${market.basisBps.toFixed(1)} bps) breached ±${policy.maxBasisBps} bps cap.`;
    return {
      allowed: false,
      reason: "BASIS_SPREAD_BREACH",
      detail,
      blockedRecord: buildBlockedRecord(signal, market, "BASIS_SPREAD_BREACH", detail),
    };
  }

  // 7. CLMM slippage & Auto-TWAP plan
  const twapPlan = planAutoTwap(signal.notionalUsd, ladder, policy.maxSlippageBps);

  return {
    allowed: true,
    twapPlan,
  };
}
