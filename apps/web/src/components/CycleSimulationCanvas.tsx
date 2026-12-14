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

const EASE_SMOOTH: [number, number, number, number] = [0.22, 1, 0.36, 1];

function formatShortUtc(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return (
    new Intl.DateTimeFormat("en-US", {
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
      timeZone: "UTC",
    }).format(d) + " UTC"
  );
}

function fmtBal(amount: number, symbol: string): string {
  const dec = symbol === "USDC" ? 2 : symbol === "SOL" ? 4 : 5;
  return `${amount.toFixed(dec)} ${symbol}`;
}

function NodeCard({ node }: { node: CycleSimulationNode }) {
  const style = NODE_STYLES[node.kind];
  const stepStr = `/${String(node.step).padStart(2, "0")}`;
  const delay = Math.min(0.6, (node.step - 1) * 0.14);

  return (
    <motion.div
      initial={{ opacity: 0, y: 12, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.36, delay, ease: EASE_SMOOTH }}
      className="h-[216px] w-full"
    >
      {/* Fixed-height Detail Card Directly Above Node */}
      <div className="flex h-full w-full flex-col justify-between rounded-xl border border-line bg-bg-soft/90 p-3.5 shadow-card transition-colors hover:border-line-strong">
        <div>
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

            {node.soldLabel && node.boughtLabel ? (
              <div className="mt-1.5 space-y-1 text-xs tabular-nums">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] text-muted">Sold</span>
                  <span className="truncate font-semibold text-fg">{node.soldLabel}</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] text-muted">Bought</span>
                  <span className="truncate font-semibold text-success">{node.boughtLabel}</span>
                </div>
              </div>
            ) : (
              <div className="mt-1.5 text-xs font-semibold tabular-nums text-fg">
                {node.headline}
              </div>
            )}

            <p className="mt-1.5 line-clamp-2 text-[11px] leading-relaxed text-muted">
              {node.detail}
            </p>
          </div>
        </div>

        {/* Pinned Bottom Balance & Status Bar */}
        <div className="flex items-center justify-between gap-2 border-t border-line/70 pt-2 text-[10px] tabular-nums text-muted">
          <span className="truncate">
            Bal:{" "}
            <strong className="font-medium text-fg">
              {fmtBal(node.balancesAfter.fundingAmount, node.balancesAfter.fundingSymbol)}
            </strong>{" "}
            ·{" "}
            <strong className="font-medium text-fg">
              {fmtBal(node.balancesAfter.equityAmount, node.balancesAfter.equitySymbol)}
            </strong>
          </span>
          {node.balanceWarning ? (
            <span className="shrink-0 font-medium text-warn">{node.balanceWarning}</span>
          ) : node.quoteLabel ? (
            <span className="shrink-0 text-accent">{node.quoteLabel}</span>
          ) : null}
        </div>
      </div>
    </motion.div>
  );
}

function ConcentricNode({
  kind,
  step,
}: {
  kind: CycleSimulationNode["kind"];
  step: number;
}) {
  const style = NODE_STYLES[kind];
  const delay = Math.min(0.6, (step - 1) * 0.14);
  return (
    <motion.div
      initial={{ scale: 0.4, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      transition={{ duration: 0.3, delay, ease: EASE_SMOOTH }}
      className={`relative z-10 flex size-5 shrink-0 items-center justify-center rounded-full border-2 bg-surface shadow-sm ${style.ringBorder}`}
    >
      <span className={`size-1.5 rounded-full ${style.dotBg}`} />
    </motion.div>
  );
}

export function CycleSimulationCanvas({
  simulation,
  loading = false,
  onRefresh,
  onClose,
}: CycleSimulationCanvasProps) {
  // Keep 3-4 node cycles on a single clean horizontal row; chunk 5+ nodes into 3-column serpentine rows
  const colsPerRow = simulation.nodes.length <= 4 ? Math.max(1, simulation.nodes.length) : 3;
  const rows: CycleSimulationNode[][] = [];
  for (let i = 0; i < simulation.nodes.length; i += colsPerRow) {
    rows.push(simulation.nodes.slice(i, i + colsPerRow));
  }
  const gridColsClass =
    colsPerRow === 4
      ? "grid-cols-4 gap-4"
      : colsPerRow === 2
      ? "grid-cols-2 gap-6"
      : "grid-cols-3 gap-6";

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, ease: EASE_SMOOTH }}
      className="relative overflow-hidden rounded-xl border border-line bg-surface p-5 shadow-card"
    >
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line pb-4">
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

      {/* Desktop Serpentine Winding Canvas (continuous animated lines, uniform fixed-height cards) */}
      <div className="mt-6 hidden lg:block">
        <div className={rows.length > 1 ? "space-y-8 pr-6" : ""}>
          {rows.map((row, rowIdx) => {
            const isReversed = rowIdx % 2 === 1;
            const hasNextRow = rowIdx < rows.length - 1;
            const displaySlots: (CycleSimulationNode | null)[] = isReversed
              ? [...Array(Math.max(0, colsPerRow - row.length)).fill(null), ...[...row].reverse()]
              : [...row, ...Array(Math.max(0, colsPerRow - row.length)).fill(null)];
            const lastRowStep = row[row.length - 1]?.step ?? 1;

            return (
              <div key={rowIdx} className="relative">
                {/* Fixed-height Cards Row */}
                <div className={`grid items-stretch ${gridColsClass}`}>
                  {displaySlots.map((node, colIdx) =>
                    node ? (
                      <NodeCard key={node.step} node={node} />
                    ) : (
                      <div key={`empty-${rowIdx}-${colIdx}`} />
                    )
                  )}
                </div>

                {/* Continuous Solid Track + Concentric Nodes Directly Underneath */}
                <div className={`relative mt-4 grid items-center py-2 ${gridColsClass}`}>
                  {displaySlots.map((node, colIdx) => {
                    const nextSlot = displaySlots[colIdx + 1] ?? null;
                    const showSegmentRight = Boolean(node && nextSlot);
                    const fromStep = isReversed
                      ? nextSlot?.step ?? 1
                      : node?.step ?? 1;
                    const lineDelay = Math.min(0.75, (fromStep - 1) * 0.14 + 0.08);

                    return (
                      <div
                        key={`node-${rowIdx}-${colIdx}`}
                        className="relative flex items-center justify-center"
                      >
                        {node ? <ConcentricNode kind={node.kind} step={node.step} /> : null}

                        {/* Continuous Solid Horizontal Connector with Smooth Draw-In */}
                        {showSegmentRight ? (
                          <div
                            aria-hidden="true"
                            className="pointer-events-none absolute left-[calc(50%+14px)] right-[calc(-50%-10px)] top-1/2 flex -translate-y-1/2 items-center"
                          >
                            <motion.div
                              initial={{ scaleX: 0 }}
                              animate={{ scaleX: 1 }}
                              transition={{
                                duration: 0.42,
                                delay: lineDelay,
                                ease: EASE_SMOOTH,
                              }}
                              style={{
                                transformOrigin: isReversed ? "right center" : "left center",
                                backgroundColor: "var(--accent)",
                                opacity: 0.78,
                              }}
                              className="h-[2px] flex-1 rounded-full"
                            />
                            <motion.svg
                              initial={{ opacity: 0, scale: 0.6 }}
                              animate={{ opacity: 1, scale: 1 }}
                              transition={{
                                duration: 0.25,
                                delay: lineDelay + 0.28,
                                ease: EASE_SMOOTH,
                              }}
                              viewBox="0 0 12 12"
                              className={`size-3.5 shrink-0 text-accent ${
                                isReversed ? "order-first mr-0.5" : "ml-0.5"
                              }`}
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="2"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            >
                              <path d={isReversed ? "M8 2.5L4 6L8 9.5" : "M4 2.5L8 6L4 9.5"} />
                            </motion.svg>
                          </div>
                        ) : null}
                      </div>
                    );
                  })}

                  {/* Full-Height Continuous Serpentine Right-Edge Connector down to Next Row's Node Track */}
                  {hasNextRow && !isReversed ? (
                    <svg
                      aria-hidden="true"
                      viewBox="0 0 180 292"
                      preserveAspectRatio="none"
                      className="pointer-events-none absolute -right-6 top-1/2 h-[292px] w-[calc(16.66%+24px)] text-accent"
                      fill="none"
                    >
                      <motion.path
                        d="M 14 2 H 152 Q 174 2 174 24 V 268 Q 174 290 152 290 H 14"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeOpacity="0.78"
                        strokeLinecap="round"
                        initial={{ pathLength: 0, opacity: 0 }}
                        animate={{ pathLength: 1, opacity: 1 }}
                        transition={{
                          duration: 0.6,
                          delay: Math.min(0.85, (lastRowStep - 1) * 0.14 + 0.14),
                          ease: EASE_SMOOTH,
                        }}
                      />
                    </svg>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Mobile / Tablet Continuous Vertical Path */}
      <div className="mt-5 space-y-4 lg:hidden">
        {simulation.nodes.map((node, idx) => (
          <div key={node.step} className="relative flex items-start gap-3">
            <div className="flex flex-col items-center pt-4">
              <ConcentricNode kind={node.kind} step={node.step} />
              {idx < simulation.nodes.length - 1 ? (
                <motion.div
                  initial={{ scaleY: 0 }}
                  animate={{ scaleY: 1 }}
                  transition={{
                    duration: 0.4,
                    delay: Math.min(0.7, idx * 0.14 + 0.1),
                    ease: EASE_SMOOTH,
                  }}
                  style={{
                    transformOrigin: "top center",
                    backgroundColor: "var(--accent)",
                    opacity: 0.78,
                  }}
                  className="mt-1.5 h-[200px] w-[2px] rounded-full"
                />
              ) : null}
            </div>
            <div className="min-w-0 flex-1">
              <NodeCard node={node} />
            </div>
          </div>
        ))}
      </div>

      {/* Transparent Disclaimer Footer */}
      <div className="mt-5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line bg-bg-soft/70 px-3.5 py-2.5 text-[11px] text-muted">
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
