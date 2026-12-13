import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { evaluatePreFlightGate, sha256Hex, signGatePass } from "../gate/evaluator.js";
import { PINE_PRESETS } from "../pine/presets.js";
import type { GateEvaluationResult, GatePass } from "../gate/types.js";
import { loadFixtureOhlcv } from "../market-data/fixtures.js";
import { VERIFIED_XSTOCKS_POOLS, findVerifiedPool } from "../market-data/registry.js";
import type { XStockPoolConfig } from "../market-data/types.js";
import { computeShadowRealityCheck } from "./calibration.js";
import type { SolanaActionGetResponse, StrategyPassportRecord } from "./types.js";

const MAX_STORED_PASSPORTS = 100;
const SEEDED_PASSPORT_TTL_MS = 7 * 24 * 60 * 60 * 1000;

const nvdaxPool = VERIFIED_XSTOCKS_POOLS.find((p) => p.ticker === "NVDAx")!;
const tslaxPool = VERIFIED_XSTOCKS_POOLS.find((p) => p.ticker === "TSLAx")!;
const guardedPreset = PINE_PRESETS.find((p) => p.id === "us-session-guarded") ?? PINE_PRESETS[0]!;

function buildSeededPassport(params: {
  id: string;
  name: string;
  pool: XStockPoolConfig;
  createdAtIso: string;
}): StrategyPassportRecord {
  const bars = loadFixtureOhlcv(params.pool.poolAddress);
  const nowMs = Date.now();
  const evaluation = evaluatePreFlightGate({
    source: guardedPreset.source,
    bars,
    poolAddress: params.pool.poolAddress,
    timeframe: "1h",
    poolLiquidityUsd: params.pool.snapshotLiquidityUsd,
    basisBps: 0,
    nowMs,
  });

  const lastBar = bars[bars.length - 1];
  const signalPx = lastBar?.close ?? 130;
  const simPx = Number(
    (signalPx * (1 + evaluation.holdoutMetrics.avgSlippageDragBps / 10_000)).toFixed(4)
  );
  const candleWindowHash = sha256Hex(
    `${params.pool.poolAddress}:1h:${bars.length}:${bars[0]?.timestampSec ?? 0}:${lastBar?.timestampSec ?? 0}`
  );
  const requestedQty = Number((250 / Math.max(1, signalPx)).toFixed(4));

  let seededGatePass: GatePass | null = null;
  if (evaluation.gatePass) {
    const unsignedPass: Omit<GatePass, "signature"> = {
      id: `gp_${params.id.replace(/[^a-z0-9]/gi, "_")}`,
      scriptSha256: evaluation.gatePass.scriptSha256,
      poolAddress: evaluation.gatePass.poolAddress,
      thresholdsFingerprint: evaluation.gatePass.thresholdsFingerprint,
      issuedAt: new Date(nowMs).toISOString(),
      expiresAt: new Date(nowMs + SEEDED_PASSPORT_TTL_MS).toISOString(),
      status: "ACTIVE",
    };
    seededGatePass = {
      ...unsignedPass,
      signature: signGatePass(unsignedPass),
    };
  }

  return {
    id: params.id,
    name: params.name,
    ticker: params.pool.ticker,
    pairLabel: params.pool.pairLabel,
    poolAddress: params.pool.poolAddress,
    timeframe: "1h",
    scriptSha256: evaluation.scriptSha256,
    candleWindowHash,
    thresholdsFingerprint: evaluation.thresholdsFingerprint,
    gateStatus: evaluation.passed ? "PASS" : "FAIL",
    gatePass: seededGatePass,
    criteria: evaluation.criteria,
    holdoutSummary: {
      barCount: evaluation.holdoutMetrics.barCount,
      closedTrades: evaluation.holdoutMetrics.closedTrades,
      netProfitUsd: evaluation.holdoutMetrics.netProfit,
      winRatePct: evaluation.holdoutMetrics.winRate,
      maxDrawdownPct: evaluation.holdoutMetrics.maxDrawdownPercent,
      avgSlippageDragBps: evaluation.holdoutMetrics.avgSlippageDragBps,
      weekendLossSharePct: evaluation.holdoutMetrics.weekendLossSharePct,
    },
    latestShadow: computeShadowRealityCheck({
      ticker: params.pool.ticker,
      side: "buy",
      requestedQty,
      executedQty: requestedQty,
      pineBarClosePx: signalPx,
      simulatedClmmFillPx: simPx,
      actualJupiterFillPx: simPx,
      simulatedStatus: evaluation.passed ? "FILLED" : "BLOCKED",
      actualStatus: evaluation.passed ? "FILLED" : "BLOCKED",
      basisBps: 0,
    }),
    solscanMemoTxSignature: null,
    createdAtIso: params.createdAtIso,
    seeded: true,
  };
}

const SEEDED_PASSPORTS: StrategyPassportRecord[] = [
  buildSeededPassport({
    id: "nvda-us-session-v1",
    name: "Nasdaq EMA Cross (US Session Guarded)",
    pool: nvdaxPool,
    createdAtIso: "2026-12-09T15:00:00.000Z",
  }),
  buildSeededPassport({
    id: "tsla-session-v1",
    name: "TSLAx Regular-Hours Momentum Guard",
    pool: tslaxPool,
    createdAtIso: "2026-12-09T16:30:00.000Z",
  }),
];

const SEEDED_PASSPORT_IDS = new Set(SEEDED_PASSPORTS.map((p) => p.id));

// Global store survives Next.js hot reloads in dev and warm serverless invocations
const globalStore = globalThis as unknown as {
  __temperPassports?: Map<string, StrategyPassportRecord>;
};


function isTestRuntime(): boolean {
  return (
    process.env.NODE_ENV === "test" ||
    Boolean(process.env.NODE_TEST_CONTEXT) ||
    process.argv.some((arg) => arg.includes(".test."))
  );
}

function resolvePassportStoreFile(): string | null {
  if (isTestRuntime() || process.env.TEMPER_DISABLE_DISK_STORE === "1") return null;
  const candidates = [
    process.env.TEMPER_DATA_DIR?.trim(),
    join(homedir(), ".temper-data"),
    join(tmpdir(), "temper-data"),
  ].filter((d): d is string => Boolean(d));

  for (const dir of candidates) {
    try {
      mkdirSync(dir, { recursive: true });
      return join(dir, "passports.json");
    } catch {
      // Try next writable directory (e.g. serverless /tmp fallback)
    }
  }
  return null;
}

function loadPersistedPassports(store: Map<string, StrategyPassportRecord>): void {
  const file = resolvePassportStoreFile();
  if (!file || !existsSync(file)) return;
  try {
    const raw = readFileSync(file, "utf8");
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return;
    for (const item of parsed) {
      if (item && typeof item === "object" && typeof (item as StrategyPassportRecord).id === "string") {
        const rec = item as StrategyPassportRecord;
        if (SEEDED_PASSPORT_IDS.has(rec.id)) {
          const seededRec = store.get(rec.id);
          if (seededRec && rec.solscanMemoTxSignature) {
            store.set(rec.id, { ...seededRec, solscanMemoTxSignature: rec.solscanMemoTxSignature });
          }
        } else {
          store.set(rec.id, { ...rec, seeded: false });
        }
      }
    }
  } catch {
    // Ignore corrupt or unreadable store file rather than crashing startup
  }
}

function persistPassports(store: Map<string, StrategyPassportRecord>): void {
  const file = resolvePassportStoreFile();
  if (!file) return;
  try {
    const toSave = Array.from(store.values()).filter(
      (r) => !r.seeded || Boolean(r.solscanMemoTxSignature)
    );
    const tmp = `${file}.tmp.${process.pid}.${randomUUID()}`;
    writeFileSync(tmp, JSON.stringify(toSave, null, 2), "utf8");
    renameSync(tmp, file);
  } catch {
    // Non-fatal in read-only environments
  }
}

function getStore(): Map<string, StrategyPassportRecord> {
  if (!globalStore.__temperPassports) {
    globalStore.__temperPassports = new Map<string, StrategyPassportRecord>();
    for (const p of SEEDED_PASSPORTS) {
      globalStore.__temperPassports.set(p.id, p);
    }
    loadPersistedPassports(globalStore.__temperPassports);
  }
  return globalStore.__temperPassports;
}

export function isSeededPassportId(id: string): boolean {
  return SEEDED_PASSPORT_IDS.has(id);
}

export function listPassports(): StrategyPassportRecord[] {
  return Array.from(getStore().values()).sort((a, b) =>
    b.createdAtIso.localeCompare(a.createdAtIso)
  );
}

export function getPassportById(id: string): StrategyPassportRecord | null {
  return getStore().get(id) ?? null;
}

const SOLANA_SIG_RE = /^[1-9A-HJ-NP-Za-km-z]{64,96}$/;

export function recordPassportAnchorSignature(
  id: string,
  signature: string
): StrategyPassportRecord | null {
  const cleanSig = signature.trim();
  if (!SOLANA_SIG_RE.test(cleanSig)) {
    throw new Error("Invalid Solana transaction signature format.");
  }
  const existing = getStore().get(id);
  if (!existing) return null;
  if (existing.solscanMemoTxSignature) {
    throw new Error("Passport is already anchored on-chain and cannot be overwritten.");
  }
  const updated: StrategyPassportRecord = {
    ...existing,
    solscanMemoTxSignature: cleanSig,
  };
  const store = getStore();
  store.set(id, updated);
  persistPassports(store);
  return updated;
}

export async function mintPassportFromGate(params: {
  name: string;
  timeframe: "5m" | "15m" | "1h" | "1d";
  evaluation: GateEvaluationResult;
  signalPriceUsd: number;
  basisBps: number;
  actualJupiterFillPx?: number;
  candleWindowSeed?: string;
}): Promise<StrategyPassportRecord> {
  const pool =
    findVerifiedPool(params.evaluation.poolAddress) ?? nvdaxPool;
  const candleWindowHash = sha256Hex(
    params.candleWindowSeed ??
      `${pool.poolAddress}:${params.timeframe}:${params.evaluation.holdoutMetrics.barCount}:${params.evaluation.scriptSha256}`
  );
  const shortHash = params.evaluation.scriptSha256.slice(0, 8);
  let id = `${pool.ticker.toLowerCase()}-${params.timeframe}-${shortHash}`;

  const store = getStore();
  // Never overwrite seeded passports or existing anchored passports.
  if (SEEDED_PASSPORT_IDS.has(id) || store.get(id)?.solscanMemoTxSignature) {
    id = `${id}-${Date.now().toString(36).slice(-4)}`;
  }

  // Enforce bounded passport store capacity (evict oldest non-seeded, unanchored entry).
  if (!store.has(id) && store.size >= MAX_STORED_PASSPORTS) {
    for (const [candidateId, candidate] of store.entries()) {
      if (!candidate.seeded && !candidate.solscanMemoTxSignature) {
        store.delete(candidateId);
        break;
      }
    }
  }

  const simPx = Number(
    (
      params.signalPriceUsd *
      (1 + params.evaluation.holdoutMetrics.avgSlippageDragBps / 10_000)
    ).toFixed(4)
  );
  const jupPx = params.actualJupiterFillPx ?? simPx;

  const record: StrategyPassportRecord = {
    id,
    name: params.name.trim().slice(0, 120) || "Custom Temper Strategy",
    ticker: pool.ticker,
    pairLabel: pool.pairLabel,
    poolAddress: pool.poolAddress,
    timeframe: params.timeframe,
    scriptSha256: params.evaluation.scriptSha256,
    candleWindowHash,
    thresholdsFingerprint: params.evaluation.thresholdsFingerprint,
    gateStatus: params.evaluation.passed ? "PASS" : "FAIL",
    gatePass: params.evaluation.gatePass ?? null,
    criteria: params.evaluation.criteria,
    holdoutSummary: {
      barCount: params.evaluation.holdoutMetrics.barCount,
      closedTrades: params.evaluation.holdoutMetrics.closedTrades,
      netProfitUsd: params.evaluation.holdoutMetrics.netProfit,
      winRatePct: params.evaluation.holdoutMetrics.winRate,
      maxDrawdownPct: params.evaluation.holdoutMetrics.maxDrawdownPercent,
      avgSlippageDragBps: params.evaluation.holdoutMetrics.avgSlippageDragBps,
      weekendLossSharePct: params.evaluation.holdoutMetrics.weekendLossSharePct,
    },
    latestShadow: computeShadowRealityCheck({
      ticker: pool.ticker,
      side: "buy",
      requestedQty: Number((250 / Math.max(1, params.signalPriceUsd)).toFixed(4)),
      executedQty: Number((250 / Math.max(1, params.signalPriceUsd)).toFixed(4)),
      pineBarClosePx: params.signalPriceUsd,
      simulatedClmmFillPx: simPx,
      actualJupiterFillPx: jupPx,
      simulatedStatus: params.evaluation.passed ? "FILLED" : "BLOCKED",
      actualStatus: params.evaluation.passed ? "FILLED" : "BLOCKED",
      basisBps: params.basisBps,
    }),
    solscanMemoTxSignature: null,
    createdAtIso: new Date().toISOString(),
  };

  store.set(record.id, record);
  persistPassports(store);
  return record;
}

export function buildSolanaActionMetadata(
  passport: StrategyPassportRecord,
  origin: string
): SolanaActionGetResponse {
  const baseHref = `${origin}/api/actions/mirror/${encodeURIComponent(passport.id)}`;
  return {
    type: "action",
    icon: `${origin}/icon.svg`,
    title: `Mirror ${passport.ticker} · ${passport.name}`,
    description: `Non-custodial Temper Strategy Passport (${passport.gateStatus}). SHA-256 ${passport.scriptSha256.slice(0, 12)}… · Holdout DD ${passport.holdoutSummary.maxDrawdownPct.toFixed(2)}% · ±75 bps Risk Firewall + SPL Memo v2 receipt.`,
    label: `Mirror ${passport.ticker}`,
    links: {
      actions: [
        {
          type: "transaction",
          label: `Mirror $25 ${passport.ticker}`,
          href: `${baseHref}?amountUsd=25`,
        },
        {
          type: "transaction",
          label: `Mirror $100 ${passport.ticker}`,
          href: `${baseHref}?amountUsd=100`,
        },
        {
          type: "transaction",
          label: "Anchor Memo (0 USDC)",
          href: `${baseHref}?mode=anchor`,
        },
        {
          type: "transaction",
          label: "Custom USDC",
          href: `${baseHref}?amountUsd={amountUsd}`,
          parameters: [
            {
              name: "amountUsd",
              label: "Order size in USDC (max $500)",
              required: true,
            },
          ],
        },
      ],
    },
  };
}
