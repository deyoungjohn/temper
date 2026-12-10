"use client";

import { useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import { ArrowRight, Check, ChevronRight, Copy, ShieldAlert, ShieldCheck } from "lucide-react";
import { playTabTick } from "@/lib/sound";
import { cn } from "@/lib/utils";
import { MotionPagination } from "@/components/motion/pagination";

export interface StrategyRegistryRow {
  id: string;
  name: string;
  description: string;
  hash: string;
  errors: number;
  warnings: number;
  diagnostics: Array<{
    ruleId: string;
    severity: "ERROR" | "WARN";
    line: number;
    message: string;
  }>;
}

export function StrategiesTable({ rows }: { rows: StrategyRegistryRow[] }) {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const pageSize = 10;
  const visibleRows = rows.slice((page - 1) * pageSize, page * pageSize);

  const toggleRow = (id: string) => {
    playTabTick();
    setExpandedId((prev) => (prev === id ? null : id));
  };

  const handleCopyHash = async (e: React.MouseEvent, id: string, hash: string) => {
    e.stopPropagation();
    try {
      await navigator.clipboard.writeText(hash);
      playTabTick();
      setCopiedId(id);
      setTimeout(() => setCopiedId((curr) => (curr === id ? null : curr)), 1600);
    } catch {
      // ignore clipboard failure
    }
  };

  return (
    <div className="divide-y divide-line">
      {/* Table Header */}
      <div className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-4 pb-3 text-[11px] font-medium uppercase tracking-wider text-muted">
        <div className="pl-7">Strategy</div>
        <div className="text-right sm:text-left">Forensic Status</div>
        <div className="w-16 text-right">Action</div>
      </div>

      {/* Expandable Rows */}
      {visibleRows.map((row) => {
        const isOpen = expandedId === row.id;
        const isError = row.errors > 0;
        const isWarn = !isError && row.warnings > 0;

        return (
          <div key={row.id} className="group">
            <div
              role="button"
              tabIndex={0}
              aria-expanded={isOpen}
              onClick={() => toggleRow(row.id)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  toggleRow(row.id);
                }
              }}
              className={cn(
                "grid cursor-pointer grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-4 rounded-control px-1 py-4 transition-colors",
                isOpen ? "bg-surface-2/40" : "hover:bg-surface-2/50"
              )}
            >
              {/* Chevron + Strategy Name */}
              <div className="flex min-w-0 items-center gap-2.5">
                <ChevronRight
                  className={cn(
                    "size-4 shrink-0 text-muted transition-transform duration-200 ease-out group-hover:text-fg",
                    isOpen && "rotate-90 text-fg"
                  )}
                />
                <span className="truncate text-sm font-medium text-fg">
                  {row.name}
                </span>
              </div>

              {/* Forensic Status Pill */}
              <div className="shrink-0">
                <span
                  className={cn(
                    "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-medium",
                    isError
                      ? "border-danger/30 bg-danger-bg text-danger"
                      : isWarn
                      ? "border-warn/30 bg-warn-bg text-warn"
                      : "border-success/25 bg-success-bg text-success"
                  )}
                >
                  {isError
                    ? `${row.errors} error · ${row.warnings} warn`
                    : isWarn
                    ? `${row.warnings} warning${row.warnings === 1 ? "" : "s"}`
                    : "CLEAN"}
                </span>
              </div>

              {/* Action Link (stops row toggle propagation) */}
              <div className="w-16 shrink-0 text-right">
                <Link
                  href="/app"
                  onClick={(e) => e.stopPropagation()}
                  className="inline-flex items-center gap-1 text-xs font-medium text-fg underline-offset-4 transition-colors hover:text-accent hover:underline"
                >
                  Load
                  <ArrowRight className="size-3" />
                </Link>
              </div>
            </div>

            {/* Smooth Expandable Details Panel (Description + Full SHA-256 Digest) */}
            <AnimatePresence initial={false}>
              {isOpen ? (
                <motion.div
                  key={`${row.id}-details`}
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: "auto", opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                  className="overflow-hidden"
                >
                  <div className="mb-3 ml-7 mr-1 space-y-3 rounded-control border border-line bg-bg-soft p-4">
                    <p className="text-xs leading-relaxed text-muted">
                      {row.description}
                    </p>

                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-[8px] border border-line bg-surface px-3 py-2">
                      <div className="min-w-0 flex-1">
                        <div className="text-[10px] font-semibold uppercase tracking-wider text-muted">
                          SHA-256 Digest
                        </div>
                        <div className="mt-0.5 truncate font-mono text-xs text-fg">
                          {row.hash}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => handleCopyHash(e, row.id, row.hash)}
                        className="inline-flex h-7 shrink-0 items-center gap-1.5 rounded-[7px] border border-line bg-surface-2 px-2.5 text-[11px] font-medium text-muted transition-colors hover:text-fg"
                      >
                        {copiedId === row.id ? (
                          <>
                            <Check className="size-3 text-success" />
                            <span className="text-success">Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="size-3" />
                            <span>Copy</span>
                          </>
                        )}
                      </button>
                    </div>

                    {row.diagnostics.length > 0 ? (
                      <div className="space-y-1.5">
                        {row.diagnostics.map((d, idx) => (
                          <div
                            key={`${d.ruleId}-${d.line}-${idx}`}
                            className={cn(
                              "flex items-start gap-2 rounded-[7px] border px-2.5 py-1.5 text-[11px]",
                              d.severity === "ERROR"
                                ? "border-danger/30 bg-danger-bg/50 text-danger"
                                : "border-warn/30 bg-warn-bg/50 text-warn"
                            )}
                          >
                            <ShieldAlert className="mt-0.5 size-3.5 shrink-0" />
                            <div className="min-w-0">
                              <span className="font-mono font-semibold">
                                [{d.severity}] {d.ruleId} (Ln {d.line})
                              </span>
                              <span className="ml-1.5 text-fg">{d.message}</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="flex items-center gap-1.5 text-[11px] text-success">
                        <ShieldCheck className="size-3.5 shrink-0" />
                        <span>Passed all static lookahead, repainting, and risk checks.</span>
                      </div>
                    )}
                  </div>
                </motion.div>
              ) : null}
            </AnimatePresence>
          </div>
        );
      })}
      {rows.length > pageSize && (
        <div className="pt-2">
          <MotionPagination
            page={page}
            totalItems={rows.length}
            pageSize={pageSize}
            onPageChange={setPage}
          />
        </div>
      )}
    </div>
  );
}
