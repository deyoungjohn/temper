"use client";

import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Activity,
  ArrowDownLeft,
  ArrowLeft,
  ArrowUpRight,
  ChevronDown,
  ExternalLink,
  Pause,
  Play,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  ShieldOff,
  Trash2,
  Zap,
} from "lucide-react";
import { CopyableHash } from "@/components/ui/copyable-hash";
import { InfoTooltip, LearnMoreTrigger } from "@/components/ui/learn-more";
import { OverflowActions, type OverflowActionItem } from "@/components/ui/overflow-actions";
import { useSolanaWallet } from "@/components/wallet/wallet-provider";
import { AgentProgress } from "@/components/motion/agent-progress";
import { useToast } from "@/components/motion/animated-toast-stack";
import { MotionPagination, MAX_ROWS_PER_PAGE } from "@/components/motion/pagination";
import {
  DateRangePicker,
  parseIsoDate,
  resolveQuickPresetRange,
  type DateRangeValue,
  type QuickRangePresetId,
} from "@/components/motion/date-range-picker";
import { formatHumanDateTime, formatTokenAmount } from "@/lib/ui-labels";
import { cn } from "@/lib/utils";

interface BotExecutionItem {
  id: string;
  executedAt: string;
  mode: "LIVE" | "PAPER";
  status: "EXECUTED" | "SIMULATED" | "BLOCKED" | "FAILED" | "SKIPPED";
  signal: "BUY" | "SELL" | "NONE";
  fundingAsset: "SOL" | "USDC";
  ticker: string;
  orderUsd: number;
  inputAmountUi: number;
  estimatedOutputUi: number;
  basisBps: number;
  signature: string | null;
  explorerUrl: string | null;
  reason: string;
}

interface BotRecordItem {
  id: string;
  name: string;
  ticker: string;
  ownerWallet: string;
  policyPda: string;
  policyId: number;
  fundingAsset: "SOL" | "USDC";
  executionMode: "LIVE" | "PAPER";
  orderUsd: number;
  maxOrderUsd: number;
  dailySpendCapUsd: number;
  dailySpentUsd: number;
  maxBasisBps: number;
  timeframe: string;
  tradeDirection?: "AUTO" | "BUY" | "SELL";
  frequencySec?: number | null;
  status: "ACTIVE" | "PAUSED" | "REVOKED";
  totalExecutions: number;
  setupSignature: string | null;
  revokeSignature: string | null;
  createdAt: string;
  updatedAt: string;
  lastEvaluatedAt: string | null;
  executions: BotExecutionItem[];
}

type StatusFilter = "all" | "executed" | "blocked" | "failed";
const PAGE_SIZE = MAX_ROWS_PER_PAGE;

export function BotDetailDashboard({ policyPda }: { policyPda: string }) {
  const [bot, setBot] = useState<BotRecordItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [actionBusy, setActionBusy] = useState<string | null>(null);
  const toast = useToast();
  const router = useRouter();
  const { ensureAuthenticatedSession, signAndSendBase64Transaction } = useSolanaWallet();
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});

  const [activePreset, setActivePreset] = useState<QuickRangePresetId | null>("all");
  const [dateRange, setDateRange] = useState<DateRangeValue | null>(null);
  const [customWindowMs, setCustomWindowMs] = useState<{ fromMs: number | null; toMs: number | null }>({
    fromMs: null,
    toMs: null,
  });
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [page, setPage] = useState(1);

  const fetchBot = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      else setRefreshing(true);
      try {
        const res = await fetch("/api/bots", { cache: "no-store" });
        if (!res.ok) {
          setBot(null);
          return;
        }
        const json = (await res.json()) as { bots?: BotRecordItem[] };
        const found = (json.bots ?? []).find((b) => b.policyPda === policyPda) ?? null;
        setBot(found);
      } catch {
        toast.error("Could not refresh bot telemetry right now.");
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [policyPda, toast]
  );

  useEffect(() => {
    void fetchBot(false);
  }, [fetchBot]);

  useEffect(() => {
    if (!bot || bot.status !== "ACTIVE") return;
    const timer = setInterval(() => {
      void fetchBot(true);
    }, 15_000);
    return () => clearInterval(timer);
  }, [bot, fetchBot]);

  const handlePresetSelect = (preset: QuickRangePresetId) => {
    setActivePreset(preset);
    const resolved = resolveQuickPresetRange(preset);
    setDateRange(resolved.range);
    setCustomWindowMs({ fromMs: resolved.fromMs, toMs: resolved.toMs });
    setPage(1);
  };

  const handleDateRangeChange = (next: DateRangeValue | null) => {
    setDateRange(next);
    if (!next?.from) {
      setActivePreset("all");
      setCustomWindowMs({ fromMs: null, toMs: null });
    } else {
      setActivePreset(null);
      const start = parseIsoDate(next.from);
      start.setHours(0, 0, 0, 0);
      const end = parseIsoDate(next.to ?? next.from);
      end.setHours(23, 59, 59, 999);
      setCustomWindowMs({ fromMs: start.getTime(), toMs: end.getTime() });
    }
    setPage(1);
  };

  const handleRunTick = async () => {
    if (!bot) return;
    setActionBusy("tick");
    try {
      const res = await fetch(`/api/bots/${encodeURIComponent(bot.id)}/tick`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ force: true }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        execution?: { status?: string; reason?: string };
        error?: string;
      };
      if (!res.ok) {
        toast.error(json.error ?? "Manual tick could not be executed.");
      } else {
        const msg = json.execution?.reason ?? "Tick evaluated.";
        if (json.execution?.status === "BLOCKED" || json.execution?.status === "FAILED") {
          toast.error(msg);
        } else {
          toast.success(msg);
        }
      }
      await fetchBot(true);
    } catch {
      toast.error("Manual tick request failed.");
    } finally {
      setActionBusy(null);
    }
  };

  const handleTogglePause = async () => {
    if (!bot) return;
    const nextAction = bot.status === "ACTIVE" ? "pause" : "resume";
    setActionBusy(nextAction);
    try {
      const res = await fetch(`/api/bots/${encodeURIComponent(bot.id)}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: nextAction }),
      });
      if (!res.ok) {
        toast.error(`Could not ${nextAction} this bot.`);
      } else {
        toast.success(nextAction === "pause" ? "Bot paused." : "Bot resumed.");
      }
      await fetchBot(true);
    } catch {
      toast.error(`Could not ${nextAction} this bot.`);
    } finally {
      setActionBusy(null);
    }
  };

  const handleRevoke = async () => {
    if (!bot) return;
    setActionBusy("revoke");
    try {
      const authed = await ensureAuthenticatedSession();
      if (!authed) {
        toast.error("Sign the wallet ownership challenge to revoke this bot.");
        return;
      }
      let revokeSignature: string | undefined;
      if (bot.setupSignature) {
        const txRes = await fetch(`/api/bots/${encodeURIComponent(bot.id)}`, {
          method: "PATCH",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ buildRevokeTx: true }),
        });
        const txData = (await txRes.json()) as {
          unsignedRevokeTransaction?: string | null;
        };
        if (txData.unsignedRevokeTransaction) {
          const sig = await signAndSendBase64Transaction(
            txData.unsignedRevokeTransaction
          );
          if (!sig) {
            toast.error("Onchain revoke signature was canceled.");
            return;
          }
          revokeSignature = sig;
        }
      }
      const res = await fetch(`/api/bots/${encodeURIComponent(bot.id)}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ status: "REVOKED", revokeSignature }),
      });
      if (!res.ok) {
        toast.error("Could not revoke this bot.");
      } else {
        toast.success("Bot revoked and stopped.");
      }
      await fetchBot(true);
    } catch {
      toast.error("Could not revoke this bot.");
    } finally {
      setActionBusy(null);
    }
  };

  const handleDelete = async () => {
    if (!bot) return;
    setActionBusy("delete");
    try {
      const authed = await ensureAuthenticatedSession();
      if (!authed) {
        toast.error("Sign the wallet ownership challenge to delete this bot.");
        return;
      }
      // Permanent Delete enforces onchain Revoke first for any live non-revoked Policy PDA
      if (bot.status !== "REVOKED" && bot.setupSignature) {
        const txRes = await fetch(`/api/bots/${encodeURIComponent(bot.id)}`, {
          method: "PATCH",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ buildRevokeTx: true }),
        });
        const txData = (await txRes.json()) as {
          unsignedRevokeTransaction?: string | null;
        };
        if (txData.unsignedRevokeTransaction) {
          const revokeSig = await signAndSendBase64Transaction(
            txData.unsignedRevokeTransaction
          );
          if (!revokeSig) {
            toast.error(
              "Onchain revoke signature is required before deleting an active bot."
            );
            return;
          }
          await fetch(`/api/bots/${encodeURIComponent(bot.id)}`, {
            method: "PATCH",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
              status: "REVOKED",
              revokeSignature: revokeSig,
            }),
          });
        }
      }
      const delRes = await fetch(`/api/bots/${encodeURIComponent(bot.id)}`, {
        method: "DELETE",
      });
      if (!delRes.ok) {
        toast.error("Could not delete this bot.");
        return;
      }
      toast.success("Bot revoked and permanently deleted.");
      router.push("/app/terminal");
    } catch {
      toast.error("Could not delete this bot.");
    } finally {
      setActionBusy(null);
    }
  };

  // Deduplicate historical repeated BLOCKED rows per (reason, UTC day) so the log stays readable
  const cleanExecutions = useMemo(() => {
    if (!bot) return [];
    const seenBlocks = new Set<string>();
    const out: BotExecutionItem[] = [];
    for (const ex of bot.executions ?? []) {
      if (ex.status === "BLOCKED" || ex.status === "FAILED") {
        const key = `${ex.status}::${ex.executedAt.slice(0, 10)}::${ex.reason}`;
        if (seenBlocks.has(key)) continue;
        seenBlocks.add(key);
      }
      out.push(ex);
    }
    return out;
  }, [bot]);

  // Date-range-filtered executions (used for both KPI totals in range and table rows)
  const rangeExecutions = useMemo(() => {
    const { fromMs, toMs } = customWindowMs;
    if (fromMs === null && toMs === null) return cleanExecutions;
    return cleanExecutions.filter((ex) => {
      const t = new Date(ex.executedAt).getTime();
      if (fromMs !== null && t < fromMs) return false;
      if (toMs !== null && t > toMs) return false;
      return true;
    });
  }, [cleanExecutions, customWindowMs]);

  const metrics = useMemo(() => {
    let boughtUsd = 0;
    let boughtUnits = 0;
    let soldUsd = 0;
    let soldUnits = 0;
    let executedCount = 0;
    let blockedCount = 0;
    let failedCount = 0;

    for (const ex of rangeExecutions) {
      if (ex.status === "EXECUTED" || ex.status === "SIMULATED") {
        executedCount += 1;
        if (ex.signal === "SELL") {
          soldUsd += ex.orderUsd;
          soldUnits += ex.inputAmountUi;
        } else {
          boughtUsd += ex.orderUsd;
          boughtUnits += ex.estimatedOutputUi;
        }
      } else if (ex.status === "BLOCKED") {
        blockedCount += 1;
      } else if (ex.status === "FAILED") {
        failedCount += 1;
      }
    }
    return {
      totalVolumeUsd: boughtUsd + soldUsd,
      boughtUsd,
      boughtUnits,
      soldUsd,
      soldUnits,
      executedCount,
      blockedCount,
      failedCount,
    };
  }, [rangeExecutions]);

  const filteredRows = useMemo(() => {
    if (statusFilter === "all") return rangeExecutions;
    if (statusFilter === "executed") {
      return rangeExecutions.filter(
        (ex) => ex.status === "EXECUTED" || ex.status === "SIMULATED"
      );
    }
    if (statusFilter === "failed") {
      return rangeExecutions.filter((ex) => ex.status === "FAILED");
    }
    return rangeExecutions.filter((ex) => ex.status === "BLOCKED");
  }, [rangeExecutions, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedRows = filteredRows.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  if (loading) {
    return (
      <div className="rounded-xl border border-line bg-surface p-8">
        <AgentProgress label="Loading Policy PDA dashboard" />
      </div>
    );
  }

  if (!bot) {
    return (
      <div className="rounded-xl border border-line bg-surface p-8 text-center">
        <ShieldAlert className="mx-auto size-8 text-muted" />
        <h2 className="mt-3 text-base font-semibold text-fg">Bot dashboard unavailable</h2>
        <p className="mx-auto mt-1.5 max-w-md text-xs text-muted">
          Connect and sign in with the owner wallet in the Automated Terminal to inspect this Policy PDA ({policyPda.slice(0, 6)}…{policyPda.slice(-6)}).
        </p>
        <Link
          href="/app/terminal"
          className="mt-5 inline-flex h-9 items-center gap-2 rounded-control bg-accent px-4 text-xs font-semibold text-accent-ink transition hover:bg-accent-hover"
        >
          <ArrowLeft className="size-3.5" />
          Back to Terminal
        </Link>
      </div>
    );
  }

  const dailyPct =
    bot.dailySpendCapUsd > 0
      ? Math.min(100, Math.round((bot.dailySpentUsd / bot.dailySpendCapUsd) * 100))
      : 0;

  return (
    <div className="space-y-5">
      {/* Top Breadcrumb + Header Card */}
      <div className="rounded-xl border border-line bg-surface p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <Link
              href="/app/terminal"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-muted transition-colors hover:text-fg"
            >
              <ArrowLeft className="size-3.5" />
              Back to Automated Terminal
            </Link>

            <div className="mt-2.5 flex flex-wrap items-center gap-2.5">
              <h1 className="text-xl font-semibold tracking-tight text-fg">{bot.name}</h1>
              <span className="rounded-full border border-line bg-bg-soft px-2.5 py-0.5 text-[11px] font-medium text-fg">
                {bot.tradeDirection === "SELL" ? `${bot.ticker} → ${bot.fundingAsset}` : bot.tradeDirection === "BUY" ? `${bot.fundingAsset} → ${bot.ticker}` : `${bot.fundingAsset} ⇄ ${bot.ticker}`}
              </span>
              <span
                className={cn(
                  "inline-flex whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold",
                  bot.status === "ACTIVE"
                    ? "bg-success-bg text-success"
                    : bot.status === "PAUSED"
                    ? "bg-warn-bg text-warn"
                    : "bg-danger-bg text-danger"
                )}
              >
                {bot.status === "ACTIVE"
                  ? bot.executionMode === "LIVE"
                    ? "Active"
                    : "Paper"
                  : bot.status === "PAUSED"
                  ? "Paused"
                  : "Revoked"}
              </span>
            </div>

            <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-muted">
              <span className="inline-flex items-center gap-1.5">
                Policy PDA:
                <CopyableHash value={bot.policyPda} head={6} tail={6} label="Copy Policy PDA" />
              </span>
              <a
                href={`https://solscan.io/account/${bot.policyPda}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 font-medium text-accent hover:underline"
              >
                Solscan Account
                <ExternalLink className="size-3" />
              </a>
              <span>·</span>
              <span>
                {bot.frequencySec && bot.frequencySec > 0
                  ? bot.frequencySec >= 3600 && bot.frequencySec % 3600 === 0
                    ? `Every ${bot.frequencySec / 3600}h`
                    : bot.frequencySec >= 60 && bot.frequencySec % 60 === 0
                    ? `Every ${bot.frequencySec / 60}m`
                    : `Every ${bot.frequencySec}s`
                  : `${bot.timeframe} candles`}
              </span>
              <span>·</span>
              <span className="inline-flex items-center gap-1 text-success">
                AES-256-GCM encrypted
                <InfoTooltip topicId="aes-encryption" />
              </span>
            </div>
            <div className="mt-1.5">
              <LearnMoreTrigger topicId="policy-pda" />
            </div>
          </div>

          {/* Live Action Controls */}
          <div className="flex flex-wrap items-center justify-end gap-2">
            <OverflowActions
              size="md"
              expandDirection="auto"
              collapseOnAction
              openLabel="More bot actions"
              closeLabel="Close bot actions"
              primaryActions={[
                {
                  id: "refresh",
                  label: "Refresh",
                  icon: (
                    <RefreshCw
                      className={cn("size-3.5", refreshing && "animate-spin")}
                    />
                  ),
                  disabled: refreshing,
                  onClick: () => void fetchBot(true),
                },
                ...(bot.status !== "REVOKED"
                  ? [
                      {
                        id: "run-tick",
                        label: actionBusy === "tick" ? "Running…" : "Run Tick",
                        icon: <Zap className="size-3.5" />,
                        disabled: Boolean(actionBusy) || bot.status !== "ACTIVE",
                        onClick: () => void handleRunTick(),
                        className:
                          "border-accent/40 bg-accent/10 font-semibold text-accent hover:bg-accent/20",
                      } satisfies OverflowActionItem,
                      {
                        id: "toggle-pause",
                        label: bot.status === "ACTIVE" ? "Pause" : "Resume",
                        icon:
                          bot.status === "ACTIVE" ? (
                            <Pause className="size-3.5" />
                          ) : (
                            <Play className="size-3.5" />
                          ),
                        disabled: Boolean(actionBusy),
                        onClick: () => void handleTogglePause(),
                      } satisfies OverflowActionItem,
                    ]
                  : []),
              ]}
              overflowActions={[
                ...(bot.status !== "REVOKED"
                  ? [
                      {
                        id: "revoke",
                        label: "Revoke",
                        icon: <ShieldOff className="size-3.5" />,
                        disabled: Boolean(actionBusy),
                        onClick: () => void handleRevoke(),
                        className:
                          "border-warn/40 bg-warn-bg font-semibold text-warn hover:opacity-90",
                      } satisfies OverflowActionItem,
                    ]
                  : []),
                {
                  id: "delete",
                  label: "Delete",
                  icon: <Trash2 className="size-3.5" />,
                  disabled: Boolean(actionBusy),
                  onClick: () => void handleDelete(),
                  className:
                    "border-danger/40 bg-danger-bg font-semibold text-danger hover:opacity-90",
                },
              ]}
            />
          </div>
        </div>


      </div>

      {/* 4-Card KPI Summary Strip */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-line bg-surface p-4">
          <div className="flex items-center justify-between text-xs text-muted">
            <span>Overall Volume</span>
            <Activity className="size-4 text-accent" />
          </div>
          <div className="mt-2 text-2xl font-semibold tabular-nums text-fg">
            ${metrics.totalVolumeUsd.toFixed(2)}
          </div>
          <p className="mt-1 text-[11px] text-muted tabular-nums">
            {metrics.executedCount} confirmed fill{metrics.executedCount === 1 ? "" : "s"} · ${bot.orderUsd.toFixed(2)}/fill
          </p>
        </div>

        <div className="rounded-xl border border-line bg-surface p-4">
          <div className="flex items-center justify-between text-xs text-muted">
            <span>Total Bought</span>
            <ArrowDownLeft className="size-4 text-success" />
          </div>
          <div className="mt-2 text-2xl font-semibold tabular-nums text-fg">
            ${metrics.boughtUsd.toFixed(2)}
          </div>
          <p className="mt-1 text-[11px] text-success tabular-nums">
            +{formatTokenAmount(metrics.boughtUnits, bot.ticker)} acquired
          </p>
        </div>

        <div className="rounded-xl border border-line bg-surface p-4">
          <div className="flex items-center justify-between text-xs text-muted">
            <span>Total Sold</span>
            <ArrowUpRight className="size-4 text-warn" />
          </div>
          <div className="mt-2 text-2xl font-semibold tabular-nums text-fg">
            ${metrics.soldUsd.toFixed(2)}
          </div>
          <p className="mt-1 text-[11px] text-muted tabular-nums">
            {metrics.soldUnits > 0
              ? `${formatTokenAmount(metrics.soldUnits, bot.ticker)} sold`
              : "Two-way BUY & SELL active"}
          </p>
        </div>

        <div className="rounded-xl border border-line bg-surface p-4">
          <div className="flex items-center justify-between text-xs text-muted">
            <span>24h Spend Cap &amp; Firewall</span>
            <ShieldCheck className="size-4 text-accent" />
          </div>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <span className="text-2xl font-semibold tabular-nums text-fg">
              ${bot.dailySpentUsd.toFixed(2)}
            </span>
            <span className="text-xs text-muted tabular-nums">
              / ${bot.dailySpendCapUsd.toFixed(2)}
            </span>
          </div>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-surface-2">
            <div
              className={cn(
                "h-full rounded-full transition-all",
                dailyPct >= 100 ? "bg-warn" : "bg-accent"
              )}
              style={{ width: `${dailyPct}%` }}
            />
          </div>
          <p className="mt-1.5 text-[11px] text-muted tabular-nums">
            ±{bot.maxBasisBps} bps max basis · {metrics.blockedCount} blocked{metrics.failedCount > 0 ? ` · ${metrics.failedCount} failed` : ""}
          </p>
        </div>
      </div>

      {/* Execution Activity Log with DateRangePicker + Quick Pills */}
      <div className="rounded-xl border border-line bg-surface p-4 sm:p-5">
        <div className="mb-4 flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
          <div>
            <h2 className="text-sm font-semibold text-fg">
              Bot Activity &amp; Execution Log ({filteredRows.length})
            </h2>
            <p className="mt-0.5 text-xs text-muted">
              Every verified swap, firewall block, and explorer transaction receipt for this Policy PDA.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Status Filter */}
            <div className="inline-flex items-center gap-1 rounded-control border border-line bg-bg-soft p-1">
              {(
                [
                  { id: "all", label: "All" },
                  { id: "executed", label: "Executed" },
                  { id: "blocked", label: "Blocked" },
                  { id: "failed", label: "Failed" },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setStatusFilter(tab.id);
                    setPage(1);
                  }}
                  className={cn(
                    "rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors",
                    statusFilter === tab.id
                      ? "bg-accent text-accent-ink shadow-xs"
                      : "text-muted hover:text-fg"
                  )}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* BeUI DateRangePicker + 24h / 7d / 30d / 90d / MTD / All pills */}
            <DateRangePicker
              value={dateRange}
              onValueChange={handleDateRangeChange}
              activePreset={activePreset}
              onPresetSelect={handlePresetSelect}
            />
          </div>
        </div>

        {pagedRows.length === 0 ? (
          <div className="rounded-control border border-line bg-bg-soft p-8 text-center text-xs text-muted">
            No executions match the selected date range and filter.
          </div>
        ) : (
          <div className="space-y-3">
            <div className="overflow-x-auto rounded-control border border-line">
              <table className="w-full min-w-[740px] text-left text-xs">
                <thead className="border-b border-line bg-bg-soft text-[11px] uppercase text-muted">
                  <tr>
                    <th className="px-3.5 py-2.5">Time (UTC)</th>
                    <th className="px-3.5 py-2.5">Side &amp; Route</th>
                    <th className="px-3.5 py-2.5">Notional</th>
                    <th className="px-3.5 py-2.5">Output</th>
                    <th className="px-3.5 py-2.5">Basis</th>
                    <th className="px-3.5 py-2.5">Status</th>
                    <th className="px-3.5 py-2.5 text-right">Transaction / Detail</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {pagedRows.map((ex) => {
                    const isExec = ex.status === "EXECUTED" || ex.status === "SIMULATED";
                    const isBlocked = ex.status === "BLOCKED";
                    const isFailed = ex.status === "FAILED";
                    const isSell = ex.signal === "SELL";
                    const hasTxLink = Boolean(ex.explorerUrl && ex.signature);
                    const isClippable = !hasTxLink && ex.reason.trim().length > 42;
                    const isExpanded = Boolean(expandedIds[ex.id]);
                    const toggleRow = () =>
                      setExpandedIds((prev) => ({ ...prev, [ex.id]: !prev[ex.id] }));

                    return (
                      <Fragment key={ex.id}>
                        <tr
                          onClick={isClippable ? toggleRow : undefined}
                          className={cn(
                            "hover:bg-surface-2/40",
                            isClippable && "cursor-pointer"
                          )}
                        >
                          <td className="whitespace-nowrap px-3.5 py-3 tabular-nums text-fg">
                            {formatHumanDateTime(ex.executedAt)}
                          </td>
                          <td className="px-3.5 py-3">
                            <div className="flex items-center gap-2">
                              <span
                                className={cn(
                                  "rounded px-1.5 py-0.5 text-[10px] font-semibold",
                                  isSell
                                    ? "bg-warn-bg text-warn"
                                    : "bg-success-bg text-success"
                                )}
                              >
                                {isSell ? "SELL" : "BUY"}
                              </span>
                              <span className="font-medium text-fg">
                                {isSell
                                  ? `${ex.ticker} → ${ex.fundingAsset}`
                                  : `${ex.fundingAsset} → ${ex.ticker}`}
                              </span>
                            </div>
                          </td>
                          <td className="whitespace-nowrap px-3.5 py-3 font-medium tabular-nums text-fg">
                            ${ex.orderUsd.toFixed(2)}
                          </td>
                          <td className="whitespace-nowrap px-3.5 py-3 tabular-nums text-fg">
                            {ex.estimatedOutputUi > 0
                              ? formatTokenAmount(ex.estimatedOutputUi, isSell ? ex.fundingAsset : ex.ticker)
                              : "—"}
                          </td>
                          <td className="whitespace-nowrap px-3.5 py-3 tabular-nums text-muted">
                            {ex.basisBps > 0 ? `${ex.basisBps.toFixed(1)} bps` : "—"}
                          </td>
                          <td className="whitespace-nowrap px-3.5 py-3">
                            <span
                              className={cn(
                                "inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold",
                                isExec
                                  ? "bg-success-bg text-success"
                                  : isBlocked
                                  ? "bg-warn-bg text-warn"
                                  : isFailed
                                  ? "bg-danger-bg text-danger"
                                  : "bg-surface-2 text-muted"
                              )}
                            >
                              {ex.status === "EXECUTED"
                                ? "Executed"
                                : ex.status === "SIMULATED"
                                ? "Simulated"
                                : ex.status === "BLOCKED"
                                ? "Blocked"
                                : ex.status === "FAILED"
                                ? "Failed"
                                : "Skipped"}
                            </span>
                          </td>
                          <td className="px-3.5 py-3 text-right">
                            {hasTxLink && ex.explorerUrl && ex.signature ? (
                              <a
                                href={ex.explorerUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 font-medium text-accent hover:underline"
                              >
                                <span className="tabular-nums">
                                  {ex.signature.slice(0, 6)}…{ex.signature.slice(-6)}
                                </span>
                                <ExternalLink className="size-3" />
                              </a>
                            ) : isClippable ? (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  toggleRow();
                                }}
                                aria-expanded={isExpanded}
                                aria-label={isExpanded ? "Hide full transaction detail" : "Show full transaction detail"}
                                className="inline-flex max-w-[280px] items-center justify-end gap-1.5 text-right text-[11px] text-muted transition-colors hover:text-fg"
                              >
                                <span className="truncate">{ex.reason}</span>
                                <ChevronDown
                                  className={cn(
                                    "size-3.5 shrink-0 transition-transform duration-200",
                                    isExpanded && "rotate-180 text-fg"
                                  )}
                                />
                              </button>
                            ) : (
                              <span className="inline-block text-[11px] text-muted">
                                {ex.reason}
                              </span>
                            )}
                          </td>
                        </tr>
                        {isClippable && isExpanded ? (
                          <tr className="bg-surface-2/35">
                            <td colSpan={7} className="px-4 py-2.5">
                              <div
                                className={cn(
                                  "border-l-2 pl-3 text-xs leading-relaxed text-fg whitespace-normal break-words",
                                  isBlocked ? "border-danger/60" : "border-accent/60"
                                )}
                              >
                                {ex.reason}
                              </div>
                            </td>
                          </tr>
                        ) : null}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <MotionPagination
              page={safePage}
              totalItems={filteredRows.length}
              pageSize={PAGE_SIZE}
              onPageChange={setPage}
            />
          </div>
        )}
      </div>
    </div>
  );
}
