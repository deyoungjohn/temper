import { randomUUID } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type {
  BotExecutionRecord,
  BotStatus,
  LiveBotRecord,
  PublicLiveBotRecord,
} from "./types.js";

const DEFAULT_STORE_DIR = path.join(os.homedir(), ".temper-data");
const DEFAULT_BOTS_FILE = path.join(DEFAULT_STORE_DIR, "bots.json");

function getBotsFilePath(customPath?: string): string {
  return customPath ?? process.env.TEMPER_BOTS_STORE_PATH ?? DEFAULT_BOTS_FILE;
}

function readAllRaw(filePath: string): LiveBotRecord[] {
  try {
    if (!fs.existsSync(filePath)) return [];
    const raw = fs.readFileSync(filePath, "utf8");
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as LiveBotRecord[]) : [];
  } catch {
    return [];
  }
}

function writeAllRaw(filePath: string, bots: LiveBotRecord[]): void {
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  const tmp = `${filePath}.tmp.${process.pid}.${randomUUID()}`;
  fs.writeFileSync(tmp, JSON.stringify(bots, null, 2), "utf8");
  fs.renameSync(tmp, filePath);
}

export function toPublicBotRecord(bot: LiveBotRecord): PublicLiveBotRecord {
  const { encryptedScript: _redacted, ...rest } = bot;
  return {
    ...rest,
    encryption: {
      algorithm: "aes-256-gcm",
      atRestEncrypted: true,
    },
  };
}

export function listBots(customPath?: string): LiveBotRecord[] {
  return readAllRaw(getBotsFilePath(customPath)).sort((a, b) =>
    b.createdAt.localeCompare(a.createdAt)
  );
}

export function listPublicBots(customPath?: string): PublicLiveBotRecord[] {
  return listBots(customPath).map(toPublicBotRecord);
}

export function getBotById(id: string, customPath?: string): LiveBotRecord | null {
  return readAllRaw(getBotsFilePath(customPath)).find((b) => b.id === id) ?? null;
}

export function upsertBot(bot: LiveBotRecord, customPath?: string): LiveBotRecord {
  const filePath = getBotsFilePath(customPath);
  const all = readAllRaw(filePath);
  const idx = all.findIndex((b) => b.id === bot.id);
  const next = { ...bot, updatedAt: new Date().toISOString() };
  if (idx >= 0) {
    all[idx] = next;
  } else {
    all.unshift(next);
  }
  writeAllRaw(filePath, all);
  return next;
}

export function updateBotStatus(
  id: string,
  updates: {
    status?: BotStatus;
    setupSignature?: string | null;
    revokeSignature?: string | null;
    executionMode?: "LIVE" | "PAPER";
    lastEvaluatedAt?: string;
    lastBarTimeSec?: number;
    dailySpentUsd?: number;
    totalExecutions?: number;
  },
  customPath?: string
): LiveBotRecord | null {
  const filePath = getBotsFilePath(customPath);
  const all = readAllRaw(filePath);
  const idx = all.findIndex((b) => b.id === id);
  if (idx < 0) return null;
  const definedUpdates = Object.fromEntries(
    Object.entries(updates).filter(([, v]) => v !== undefined)
  );
  const updated: LiveBotRecord = {
    ...all[idx]!,
    ...definedUpdates,
    updatedAt: new Date().toISOString(),
  };
  all[idx] = updated;
  writeAllRaw(filePath, all);
  return updated;
}

export function appendBotExecution(
  id: string,
  execution: BotExecutionRecord,
  customPath?: string
): LiveBotRecord | null {
  const filePath = getBotsFilePath(customPath);
  const all = readAllRaw(filePath);
  const idx = all.findIndex((b) => b.id === id);
  if (idx < 0) return null;
  const existing = all[idx]!;
  const isSuccess = execution.status === "EXECUTED" || execution.status === "SIMULATED";
  const prevUtcDay = existing.lastEvaluatedAt ? existing.lastEvaluatedAt.slice(0, 10) : null;
  const currUtcDay = execution.executedAt.slice(0, 10);
  const baseDailySpent = prevUtcDay && prevUtcDay !== currUtcDay ? 0 : existing.dailySpentUsd;
  const nextExecutions = [execution, ...existing.executions].slice(0, 100);
  const updated: LiveBotRecord = {
    ...existing,
    lastEvaluatedAt: execution.executedAt,
    dailySpentUsd: isSuccess
      ? Number((baseDailySpent + execution.orderUsd).toFixed(2))
      : baseDailySpent,
    totalExecutions: isSuccess ? existing.totalExecutions + 1 : existing.totalExecutions,
    executions: nextExecutions,
    updatedAt: new Date().toISOString(),
  };
  all[idx] = updated;
  writeAllRaw(filePath, all);
  return updated;
}

export function deleteBot(id: string, customPath?: string): boolean {
  const filePath = getBotsFilePath(customPath);
  const all = readAllRaw(filePath);
  const filtered = all.filter((b) => b.id !== id);
  if (filtered.length === all.length) return false;
  writeAllRaw(filePath, filtered);
  return true;
}
