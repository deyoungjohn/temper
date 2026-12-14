export type BotFundingAsset = "SOL" | "USDC";
export type BotStatus = "ACTIVE" | "PAUSED" | "REVOKED";
export type BotExecutionMode = "LIVE" | "PAPER";
export type BotExecutionSignal = "BUY" | "SELL" | "NONE";
export type BotTradeDirection = "AUTO" | "BUY" | "SELL";

export interface EncryptedScriptEnvelope {
  algorithm: "aes-256-gcm";
  ivHex: string;
  authTagHex: string;
  ciphertextHex: string;
}

export interface BotExecutionRecord {
  id: string;
  executedAt: string;
  mode: BotExecutionMode;
  status: "EXECUTED" | "SIMULATED" | "BLOCKED" | "FAILED" | "SKIPPED";
  signal?: BotExecutionSignal;
  fundingAsset: BotFundingAsset;
  inputMint: string;
  outputMint: string;
  ticker: string;
  inputAmountUi: number;
  estimatedOutputUi: number;
  orderUsd: number;
  basisBps: number;
  signature: string | null;
  explorerUrl: string | null;
  reason: string;
}

export interface LiveBotRecord {
  id: string;
  name: string;
  ownerWallet: string;
  policyId: string;
  policyPda: string;
  programId: string;
  delegatePubkey: string;
  oraclePubkey: string;
  fundingAsset: BotFundingAsset;
  inputMint: string;
  outputMint: string;
  ticker: string;
  poolAddress: string;
  timeframe: "5m" | "15m" | "1h" | "1d";
  tradeDirection?: BotTradeDirection;
  frequencySec?: number | null;
  orderUsd: number;
  maxOrderUsd: number;
  dailySpendCapUsd: number;
  maxBasisBps: number;
  maxDrawdownPct: number;
  scriptSha256: string;
  encryptedScript: EncryptedScriptEnvelope;
  status: BotStatus;
  executionMode: BotExecutionMode;
  setupSignature: string | null;
  revokeSignature: string | null;
  lastEvaluatedAt: string | null;
  lastBarTimeSec: number | null;
  dailySpentUsd: number;
  totalExecutions: number;
  executions: BotExecutionRecord[];
  createdAt: string;
  updatedAt: string;
}

export type PublicLiveBotRecord = Omit<LiveBotRecord, "encryptedScript"> & {
  encryption: {
    algorithm: "aes-256-gcm";
    atRestEncrypted: true;
  };
};
