"use client";

import { motion } from "framer-motion";
import { RefreshCw, ShieldAlert, ShieldCheck, Sparkles, Wallet, X } from "lucide-react";
import type { CycleSimulationNode, CycleSimulationResult } from "@temper/core";

interface CycleSimulationCanvasProps {
  simulation: CycleSimulationResult;
  loading?: boolean;
  onRefresh: () => void;
  onClose: () => void;
}

const NODE_STYLES: Record<
  CycleSimulationNode["kind"],
  {
    pillBg: string;
    dotBg: string;
    barBorder: string;
    ringBorder: string;
  }
> = {
  START: {
    pillBg: "bg-accent/15 text-accent",
    dotBg: "bg-accent",
    barBorder: "border-accent",
    ringBorder: "border-accent",
  },
  BUY: {
    pillBg: "bg-success-bg text-success",
    dotBg: "bg-success",
    barBorder: "border-success",
    ringBorder: "border-success",
  },
  SELL: {
    pillBg: "bg-warn-bg text-warn",
    dotBg: "bg-warn",
    barBorder: "border-warn",
    ringBorder: "border-warn",
  },
  BLOCKED: {
    pillBg: "bg-danger-bg text-danger",
    dotBg: "bg-danger",
    barBorder: "border-danger",
    ringBorder: "border-danger",
  },
  SUMMARY: {
    pillBg: "bg-accent/15 text-accent",
    dotBg: "bg-accent",
    barBorder: "border-accent",
    ringBorder: "border-accent",
  },
};

function formatShortUtc(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat("en-US", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZone: "UTC",
  }).format(d) + " UTC";
}

function fmtBal(amount: number, symbol: string): string {
  const dec = symbol === "USDC" ? 2 : symbol === "SOL" ? 4 : 5;
  return `${amount.toFixed(dec)} ${symbol}`;
}

function NodeCard({ node }: { node: CycleSimulationNode }) {
  const style = NODE_STYLES[node.kind];
  const stepStr = `/${String(node.step).padStart(2, "0")}`;

  return (
    <motion.div
      initial={{ opacity: 0, y: 12, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.32, delay: Math.min(0.45, (node.step - 1) * 0.08) }}
      className="flex flex-col items-center"
    >
      {/* Detail Rectangle Above Node */}
      <div className="w-full rounded-xl border border-line bg-bg-soft/90 p-3.5 shadow-card transition-colors hover:border-line-strong">
        <div className="mb-2.5 flex items-center justify-between gap-2">
          <span
            className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${style.pillBg}`}
          >
            <span className={`size-1.5 rounded-full ${style.dotBg}`} />
            {node.badge}
          </span>
          <span className="text-[11px] font-medium tabular-nums text-muted">
            {stepStr}
          </span>
        </div>

        <div className={`border-l-2 pl-3 ${style.barBorder}`}>
          <div className="flex flex-wrap items-center gap-1.5 text-[11px] tabular-nums text-muted">
            <span className="font-semibold text-fg">{node.offsetLabel}</span>
            <span>·</span>
            <span>{formatShortUtc(node.timestampIso)}</span>
          </div>

          <div className="mt-1 text-xs font-semibold tabular-nums text-fg">
            {node.headline}
          </div>

          <p className="mt-1 text-[11px] leading-relaxed text-muted">
            {node.detail}
          </p>

          <div className="mt-2 flex flex-wrap items-center justify-between gap-1.5 border-t border-line/70 pt-2 text-[10px] tabular-nums text-muted">
            <span>
              Bal:{" "}
              <strong className="font-medium text-fg">
                {fmtBal(node.balancesAfter.fundingAmount, node.balancesAfter.fundingSymbol)}
              </strong>{" "}
              ·{" "}
              <strong className="font-medium text-fg">
                {fmtBal(node.balancesAfter.equityAmount, node.balancesAfter.equitySymbol)}
              </strong>
            </span>
            {node.quoteLabel ? (
              <span className="text-accent">{node.quoteLabel}</span>
            ) : null}
          </div>
        </div>
      </div>
    </motion.div>
  );
}

function ConcentricNode({ kind }: { kind: CycleSimulationNode["kind"] }) {
  const style = NODE_STYLES[kind];
  return (
    <div
      className={`relative z-10 flex size-5 shrink-0 items-center justify-center rounded-full border-2 bg-surface shadow-sm ${style.ringBorder}`}
    >
      <span className={`size-1.5 rounded-full ${style.dotBg}`} />
    </div>
  );
}

export function CycleSimulationCanvas({
  simulation,
  loading = false,
  onRefresh,
  onClose,
}: CycleSimulationCanvasProps) {
  // Chunk nodes into rows of 3 for desktop serpentine layout
  const rows: CycleSimulationNode[][] = [];
  for (let i = 0; i < simulation.nodes.length; i += 3) {
    rows.push(simulation.nodes.slice(i, i + 3));
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      className="relative overflow-hidden rounded-xl border border-line bg-surface p-5 shadow-card"
    >
      {/* Subtle theme-aware blue radial ambient glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 left-1/2 h-48 w-[420px] -translate-x-1/2 rounded-full blur-3xl"
        style={{
          background:
            "radial-gradient(ellipse at center, rgba(29, 107, 255, 0.14) 0%, rgba(29, 107, 255, 0) 70%)",
        }}
      />

      {/* Header */}
      <div className="relative z-10 flex flex-wrap items-start justify-between gap-3 border-b border-line pb-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <Sparkles className="size-4 text-accent" />
            <h3 className="text-sm font-semibold text-fg">
              1-Cycle Dry-Run Simulation · {simulation.ticker}
            </h3>
            <span
              className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                simulation.walletBalanceSource === "live"
                  ? "bg-success-bg text-success"
                  : "bg-accent/15 text-accent"
              }`}
            >
              <Wallet className="size-3" />
              {simulation.walletBalanceSource === "live"
                ? "Live Wallet Balances"
                : "Reference Balance"}
            </span>
            <span
              className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                simulation.basisPassed
                  ? "bg-success-bg text-success"
                  : "bg-danger-bg text-danger"
              }`}
            >
              {simulation.basisPassed ? (
                <ShieldCheck className="size-3" />
              ) : (
                <ShieldAlert className="size-3" />
              )}
              Basis {simulation.liveBasisBps} / ±{simulation.maxBasisBps} bps
            </span>
          </div>
          <p className="mt-1 text-xs text-muted">
            {simulation.scheduleLabel} ·{" "}
            {simulation.quoteSource === "jupiter-v1"
              ? "Live Jupiter Swap V1 dry quotes (zero signature, zero funds spent)"
              : "Spot price estimate (zero signature, zero funds spent)"}
          </p>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={loading}
            onClick={onRefresh}
            className="inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-control border border-line bg-bg-soft px-3 text-xs font-medium text-fg transition hover:border-line-strong disabled:opacity-50"
          >
            <RefreshCw className={`size-3.5 ${loading ? "animate-spin" : ""}`} />
            Re-simulate
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close simulation canvas"
            className="inline-flex size-8 items-center justify-center rounded-control border border-line bg-bg-soft text-muted transition hover:border-line-strong hover:text-fg"
          >
            <X className="size-3.5" />
          </button>
        </div>
      </div>

      {/* Desktop Serpentine Winding Canvas (3 cards per row, alternating L->R and R->L) */}
      <div className="relative z-10 mt-6 hidden lg:block">
        <div className="space-y-2">
          {rows.map((row, rowIdx) => {
            const isReversed = rowIdx % 2 === 1;
            const hasNextRow = rowIdx < rows.length - 1;
            // Pad incomplete reversed rows on the left so the serpentine connection lines up on the right edge
            const displaySlots: (CycleSimulationNode | null)[] = isReversed
              ? [...Array(Math.max(0, 3 - row.length)).fill(null), ...[...row].reverse()]
              : [...row, ...Array(Math.max(0, 3 - row.length)).fill(null)];

            return (
              <div key={rowIdx} className="relative">
                {/* Cards Row */}
                <div className="grid grid-cols-3 gap-6">
                  {displaySlots.map((node, colIdx) =>
                    node ? (
                      <NodeCard key={node.step} node={node} />
                    ) : (
                      <div key={`empty-${rowIdx}-${colIdx}`} />
                    )
                  )}
                </div>

                {/* Dotted Track + Concentric Nodes Row Directly Underneath Cards */}
                <div className="relative mt-4 grid grid-cols-3 items-center gap-6 py-2">
                  {displaySlots.map((node, colIdx) => {
                    // Determine if there is an adjacent active node to the right in this row
                    const nextSlot = displaySlots[colIdx + 1] ?? null;
                    const showSegmentRight = Boolean(node && nextSlot);

                    return (
                      <div
                        key={`node-${rowIdx}-${colIdx}`}
                        className="relative flex items-center justify-center"
                      >
                        {node ? <ConcentricNode kind={node.kind} /> : null}

                        {/* Dotted horizontal connector to the next column's node */}
                        {showSegmentRight ? (
                          <div
                            aria-hidden="true"
                            className="pointer-events-none absolute left-[calc(50%+14px)] right-[calc(-50%-10px)] top-1/2 flex -translate-y-1/2 items-center"
                          >
                            <div className="h-0 w-full border-t-2 border-dotted border-accent/60" />
                            <svg
                              viewBox="0 0 12 12"
                              className={`size-3.5 shrink-0 text-accent ${
                                isReversed ? "order-first mr-1 rotate-180" : "ml-1"
                              }`}
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="2"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            >
                              <path d="M4 2.5L8 6L4 9.5" />
                            </svg>
                          </div>
                        ) : null}
                      </div>
                    );
                  })}
                </div>

                {/* Serpentine U-Turn Dotted Connector into Next Row */}
                {hasNextRow ? (
                  <div
                    aria-hidden="true"
                    className={`pointer-events-none relative h-8 w-full ${
                      isReversed ? "pl-[16.66%]" : "pr-[16.66%]"
                    }`}
                  >
                    <svg
                      viewBox="0 0 100 40"
                      preserveAspectRatio="none"
                      className={`h-full w-16 text-accent/65 ${
                        isReversed ? "mr-auto" : "ml-auto"
                      }`}
                      fill="none"
                    >
                      {isReversed ? (
                        <path
                          d="M 50 0 C 12 0, 12 40, 50 40"
                          stroke="currentColor"
                          strokeWidth="2.5"
                          strokeDasharray="3 5"
                          strokeLinecap="round"
                        />
                      ) : (
                        <path
                          d="M 50 0 C 88 0, 88 40, 50 40"
                          stroke="currentColor"
                          strokeWidth="2.5"
                          strokeDasharray="3 5"
                          strokeLinecap="round"
                        />
                      )}
                    </svg>
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      </div>

      {/* Mobile / Tablet Vertical Dotted Path */}
      <div className="relative z-10 mt-5 space-y-4 lg:hidden">
        {simulation.nodes.map((node, idx) => (
          <div key={node.step} className="relative flex items-start gap-3">
            <div className="flex flex-col items-center pt-4">
              <ConcentricNode kind={node.kind} />
              {idx < simulation.nodes.length - 1 ? (
                <div className="mt-1.5 h-16 border-l-2 border-dotted border-accent/55" />
              ) : null}
            </div>
            <div className="min-w-0 flex-1">
              <NodeCard node={node} />
            </div>
          </div>
        ))}
      </div>

      {/* Transparent Disclaimer Footer */}
      <div className="relative z-10 mt-5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line bg-bg-soft/70 px-3.5 py-2.5 text-[11px] text-muted">
        <span>{simulation.disclaimer}</span>
        <span className="whitespace-nowrap font-medium tabular-nums text-fg">
          {simulation.totalFillsPlanned} simulated{" "}
          {simulation.totalFillsPlanned === 1 ? "fill" : "fills"} · $
          {simulation.totalSimulatedUsd.toFixed(2)} notional
        </span>
      </div>
    </motion.div>
  );
}
