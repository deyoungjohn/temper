"use client";

import { Fragment, useCallback, useMemo, useState } from "react";
import Link from "next/link";
import {
  Activity,
  Anchor,
  CheckCircle2,
  ChevronDown,
  ExternalLink,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Wallet,
} from "lucide-react";
import { MotionPagination } from "@/components/motion/pagination";
import { CopyableHash } from "@/components/ui/copyable-hash";
import { useSolanaWallet } from "@/components/wallet/wallet-provider";
import { formatHumanDateTime, formatUiUsd } from "@/lib/ui-labels";
import { playTabTick } from "@/lib/sound";
import { cn } from "@/lib/utils";

export interface OverviewTransactionRow {
  id: string;
  timestamp: string;
  category: "swap" | "policy" | "passport" | "blocked";
  typeLabel: string;
  strategyName: string;
  ticker: string;
  ownerWallet: string | null;
  fundingLabel: string;
  notionalUsd: number | null;
  statusLabel: string;
  statusTone: "success" | "accent" | "warning" | "danger" | "muted";
  signature: string | null;
  explorerUrl: string | null;
  detailHref: string;
  note: string;
}

type FilterKey = "all" | "swap" | "policy" | "passport" | "blocked";

const FILTERS: Array<{ key: FilterKey; label: string }> = [
  { key: "all", label: "All" },
  { key: "swap", label: "Swaps" },
  { key: "policy", label: "Policies" },
  { key: "passport", label: "Passports" },
  { key: "blocked", label: "Blocked" },
];

export function OverviewTransactionsTable({
  initialRows,
}: {
  initialRows: OverviewTransactionRow[];
}) {
  const { publicKey } = useSolanaWallet();
  const [rows, setRows] = useState<OverviewTransactionRow[]>(initialRows);
  const [filter, setFilter] = useState<FilterKey>("all");
  const [onlyMyWallet, setOnlyMyWallet] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [page, setPage] = useState(1);
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const pageSize = 10;

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    playTabTick();
    try {
      const [botsRes, passportsRes] = await Promise.all([
        fetch("/api/bots"),
        fetch("/api/passports"),
      ]);

      const nextRows: OverviewTransactionRow[] = [];

      if (botsRes.ok) {
        const botsJson = (await botsRes.json()) as {
          bots?: Array<{
            id: string;
            policyPda?: string;
            name: string;
            ticker: string;
            ownerWallet: string;
            fundingAsset: "SOL" | "USDC";
            dailySpendCapUsd: number;
            setupSignature: string | null;
            revokeSignature: string | null;
            createdAt: string;
            updatedAt: string;
            executions?: Array<{
              id: string;
              executedAt: string;
              mode: "LIVE" | "PAPER";
              status: "EXECUTED" | "SIMULATED" | "BLOCKED" | "SKIPPED";
              signal?: "BUY" | "SELL" | "NONE";
              fundingAsset: "SOL" | "USDC";
              ticker: string;
              orderUsd: number;
              signature: string | null;
              explorerUrl: string | null;
              reason: string;
            }>;
          }>;
        };

        for (const bot of botsJson.bots ?? []) {
          if (bot.setupSignature) {
            nextRows.push({
              id: `policy-setup-${bot.id}`,
              timestamp: bot.createdAt,
              category: "policy",
              typeLabel: "Policy Setup",
              strategyName: bot.name,
              ticker: bot.ticker,
              ownerWallet: bot.ownerWallet,
              fundingLabel: `${bot.fundingAsset} cap`,
              notionalUsd: bot.dailySpendCapUsd,
              statusLabel: "Initialized",
              statusTone: "accent",
              signature: bot.setupSignature,
              explorerUrl: `https://solscan.io/tx/${bot.setupSignature}`,
              detailHref: bot.policyPda ? `/app/terminal/${encodeURIComponent(bot.policyPda)}` : "/app/terminal",
              note: "Onchain Risk Firewall Policy PDA initialized.",
            });
          }

          if (bot.revokeSignature) {
            nextRows.push({
              id: `policy-revoke-${bot.id}`,
              timestamp: bot.updatedAt,
              category: "policy",
              typeLabel: "Policy Revoked",
              strategyName: bot.name,
              ticker: bot.ticker,
              ownerWallet: bot.ownerWallet,
              fundingLabel: bot.fundingAsset,
              notionalUsd: null,
              statusLabel: "Revoked",
              statusTone: "warning",
              signature: bot.revokeSignature,
              explorerUrl: `https://solscan.io/tx/${bot.revokeSignature}`,
              detailHref: bot.policyPda ? `/app/terminal/${encodeURIComponent(bot.policyPda)}` : "/app/terminal",
              note: "Owner revoked automated delegate authority onchain.",
            });
          }

          const seenBotBlocks = new Set<string>();
          for (const exec of bot.executions ?? []) {
            const isBlocked = exec.status === "BLOCKED";
            if (isBlocked) {
              const blkKey = `${exec.executedAt.slice(0, 10)}::${exec.reason}`;
              if (seenBotBlocks.has(blkKey)) continue;
              seenBotBlocks.add(blkKey);
            }
            const isExecuted = exec.status === "EXECUTED";
            const isSimulated = exec.status === "SIMULATED";
            nextRows.push({
              id: `exec-${bot.id}-${exec.id}`,
              timestamp: exec.executedAt,
              category: isBlocked ? "blocked" : "swap",
              typeLabel: isBlocked
                ? "Firewall Blocked"
                : exec.mode === "LIVE"
                ? "Live Swap"
                : "Paper Fill",
              strategyName: bot.name,
              ticker: exec.ticker,
              ownerWallet: bot.ownerWallet,
              fundingLabel: exec.signal === "SELL" ? `${exec.ticker} to ${exec.fundingAsset}` : `${exec.fundingAsset} to ${exec.ticker}`,
              notionalUsd: exec.orderUsd,
              statusLabel: isExecuted
                ? "Confirmed"
                : isSimulated
                ? "Simulated"
                : isBlocked
                ? "Blocked"
                : "Skipped",
              statusTone: isExecuted
                ? "success"
                : isSimulated
                ? "accent"
                : isBlocked
                ? "danger"
                : "muted",
              signature: exec.signature,
              explorerUrl:
                exec.explorerUrl ??
                (exec.signature ? `https://solscan.io/tx/${exec.signature}` : null),
              detailHref: bot.policyPda ? `/app/terminal/${encodeURIComponent(bot.policyPda)}` : "/app/terminal",
              note: exec.reason,
            });
          }
        }
      }

      if (passportsRes.ok) {
        const passportsJson = (await passportsRes.json()) as {
          passports?: Array<{
            id: string;
            name: string;
            ticker: string;
            createdAtIso: string;
            solscanMemoTxSignature?: string | null;
          }>;
        };

        for (const p of passportsJson.passports ?? []) {
          if (!p.solscanMemoTxSignature) continue;
          nextRows.push({
            id: `passport-${p.id}`,
            timestamp: p.createdAtIso,
            category: "passport",
            typeLabel: "Passport Anchor",
            strategyName: p.name,
            ticker: p.ticker,
            ownerWallet: null,
            fundingLabel: "SPL Memo v2",
            notionalUsd: null,
            statusLabel: "Anchored",
            statusTone: "success",
            signature: p.solscanMemoTxSignature,
            explorerUrl: `https://solscan.io/tx/${p.solscanMemoTxSignature}`,
            detailHref: `/passport/${encodeURIComponent(p.id)}`,
            note: "Strategy Passport SHA-256 anchored on Solana.",
          });
        }
      }

      nextRows.sort(
        (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
      );
      setRows(nextRows);
      setPage(1);
    } catch {
      // Preserve existing table rows on transient error
    } finally {
      setRefreshing(false);
    }
  }, []);

  const filteredRows = useMemo(() => {
    return rows.filter((row) => {
      if (filter !== "all" && row.category !== filter) return false;
      if (onlyMyWallet && publicKey) {
        return row.ownerWallet === publicKey;
      }
      return true;
    });
  }, [rows, filter, onlyMyWallet, publicKey]);

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const visibleRows = filteredRows.slice(
    (safePage - 1) * pageSize,
    safePage * pageSize
  );

  return (
    <div className="rounded-card border border-line bg-surface shadow-card">
      {/* Header & Filters */}
      <div className="flex flex-col gap-3 border-b border-line px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Activity className="size-4 text-accent" aria-hidden="true" />
            <h2 className="text-[15px] font-semibold tracking-[-0.015em] text-fg">
              Executed Transactions
            </h2>
            <span className="rounded-full bg-surface-2 px-2 py-0.5 text-[11px] font-medium text-muted tabular-nums">
              {filteredRows.length}
            </span>
          </div>
          <p className="mt-0.5 text-xs font-caption text-muted">
            Live Jupiter swaps, paper fills, onchain Risk Firewall policies, and anchored Strategy Passports executed via Temper.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-control border border-line bg-surface-2/60 p-0.5">
            {FILTERS.map((item) => {
              const active = filter === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => {
                    playTabTick();
                    setFilter(item.key);
                    setPage(1);
                  }}
                  className={cn(
                    "rounded-[8px] px-2.5 py-1 text-xs font-medium transition-colors",
                    active
                      ? "bg-accent text-accent-ink shadow-sm"
                      : "text-muted hover:text-fg"
                  )}
                >
                  {item.label}
                </button>
              );
            })}
          </div>

          {publicKey ? (
            <button
              type="button"
              onClick={() => {
                playTabTick();
                setOnlyMyWallet((v) => !v);
                setPage(1);
              }}
              className={cn(
                "inline-flex h-8 items-center gap-1.5 rounded-control border px-2.5 text-xs font-medium transition-colors",
                onlyMyWallet
                  ? "border-accent/40 bg-accent/10 text-accent"
                  : "border-line bg-surface-2/60 text-muted hover:text-fg"
              )}
            >
              <Wallet className="size-3.5" aria-hidden="true" />
              My Wallet
            </button>
          ) : null}

          <button
            type="button"
            disabled={refreshing}
            onClick={() => void handleRefresh()}
            aria-label="Refresh transactions"
            className="inline-flex h-8 items-center gap-1.5 rounded-control border border-line bg-surface-2/60 px-2.5 text-xs font-medium text-muted transition-colors hover:bg-surface-2 hover:text-fg disabled:opacity-50"
          >
            <RefreshCw
              className={cn("size-3.5", refreshing && "animate-spin")}
              aria-hidden="true"
            />
            Refresh
          </button>
        </div>
      </div>

      {/* Table or Empty State */}
      {visibleRows.length === 0 ? (
        <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
          <span className="grid size-10 place-items-center rounded-full border border-line bg-surface-2 text-muted">
            <ShieldCheck className="size-5" aria-hidden="true" />
          </span>
          <h3 className="mt-3 text-sm font-semibold text-fg">
            {onlyMyWallet
              ? "No transactions recorded for this wallet yet"
              : "No transactions executed via Temper yet"}
          </h3>
          <p className="mt-1 max-w-md text-xs leading-relaxed text-muted">
            Deploy an automated bot in the Terminal or anchor a Strategy Passport from the Backtester to see live Solana signatures and firewall receipts here.
          </p>
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
            <Link
              href="/app/terminal"
              className="inline-flex h-8 items-center rounded-control bg-accent px-3.5 text-xs font-medium text-accent-ink transition-colors hover:bg-accent-hover"
            >
              Open Terminal
            </Link>
            <Link
              href="/app/backtester"
              className="inline-flex h-8 items-center rounded-control border border-line bg-surface-2 px-3.5 text-xs font-medium text-fg transition-colors hover:bg-surface"
            >
              Open Backtester
            </Link>
          </div>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-line bg-surface-2/40 text-xs font-medium text-muted">
                <th className="px-5 py-3">Time (UTC)</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">Strategy &amp; Asset</th>
                <th className="px-4 py-3">Route / Detail</th>
                <th className="px-4 py-3 text-right">Notional</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-5 py-3 text-right">Transaction</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {visibleRows.map((row) => {
                const isClippable = row.note.trim().length > 42;
                const isExpanded = Boolean(expandedIds[row.id]);
                const toggleRow = () =>
                  setExpandedIds((prev) => ({ ...prev, [row.id]: !prev[row.id] }));

                return (
                  <Fragment key={row.id}>
                    <tr className="transition-colors hover:bg-surface-2/40">
                      <td className="whitespace-nowrap px-5 py-3.5 text-muted tabular-nums">
                        {formatHumanDateTime(row.timestamp)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5">
                        <span className="inline-flex items-center gap-1.5 font-medium text-fg">
                          {row.category === "blocked" ? (
                            <ShieldAlert className="size-3.5 text-danger" aria-hidden="true" />
                          ) : row.category === "passport" ? (
                            <Anchor className="size-3.5 text-accent" aria-hidden="true" />
                          ) : (
                            <CheckCircle2 className="size-3.5 text-success" aria-hidden="true" />
                          )}
                          {row.typeLabel}
                        </span>
                      </td>
                      <td className="max-w-[220px] px-4 py-3.5">
                        <Link
                          href={row.detailHref}
                          className="block truncate font-medium text-fg hover:text-accent"
                        >
                          {row.strategyName}
                        </Link>
                        <span className="text-[11px] text-muted">{row.ticker}</span>
                      </td>
                      <td className="max-w-[260px] px-4 py-3.5">
                        <div className="truncate text-fg">{row.fundingLabel}</div>
                        {isClippable ? (
                          <button
                            type="button"
                            onClick={toggleRow}
                            aria-expanded={isExpanded}
                            aria-label={isExpanded ? "Hide full detail message" : "Show full detail message"}
                            className="mt-0.5 inline-flex max-w-full items-center gap-1 text-left text-[11px] text-muted transition-colors hover:text-fg"
                          >
                            <span className="truncate">{row.note}</span>
                            <ChevronDown
                              className={cn(
                                "size-3.5 shrink-0 transition-transform duration-200",
                                isExpanded && "rotate-180 text-fg"
                              )}
                            />
                          </button>
                        ) : (
                          <div className="text-[11px] text-muted">{row.note}</div>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 text-right font-medium text-fg tabular-nums">
                        {row.notionalUsd !== null ? formatUiUsd(row.notionalUsd) : "—"}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5">
                        <span
                          className={cn(
                            "inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-medium",
                            row.statusTone === "success" &&
                              "border-success/30 bg-success-bg text-success",
                            row.statusTone === "accent" &&
                              "border-accent/30 bg-accent/10 text-accent",
                            row.statusTone === "warning" &&
                              "border-warning/30 bg-warning-bg text-warning",
                            row.statusTone === "danger" &&
                              "border-danger/30 bg-danger-bg text-danger",
                            row.statusTone === "muted" &&
                              "border-line bg-surface-2 text-muted"
                          )}
                        >
                          {row.statusLabel}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-5 py-3.5 text-right">
                        {row.signature ? (
                          <div className="inline-flex items-center justify-end gap-2">
                            <CopyableHash
                              value={row.signature}
                              head={4}
                              tail={4}
                              label="Copy transaction signature"
                            />
                            {row.explorerUrl ? (
                              <a
                                href={row.explorerUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                aria-label="View transaction on Solscan"
                                className="inline-flex items-center gap-1 text-[11px] font-semibold text-accent hover:underline"
                              >
                                Solscan
                                <ExternalLink className="size-3" aria-hidden="true" />
                              </a>
                            ) : null}
                          </div>
                        ) : (
                          <span className="text-[11px] text-muted">Offchain</span>
                        )}
                      </td>
                    </tr>
                    {isClippable && isExpanded ? (
                      <tr className="bg-surface-2/35">
                        <td colSpan={7} className="px-5 py-2.5">
                          <div
                            className={cn(
                              "border-l-2 pl-3 text-xs leading-relaxed text-fg whitespace-normal break-words",
                              row.category === "blocked" ? "border-danger/60" : "border-accent/60"
                            )}
                          >
                            {row.note}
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
      )}

      {filteredRows.length > pageSize ? (
        <div className="border-t border-line px-5 py-3">
          <MotionPagination
            page={safePage}
            totalItems={filteredRows.length}
            pageSize={pageSize}
            onPageChange={setPage}
          />
        </div>
      ) : null}
    </div>
  );
}
