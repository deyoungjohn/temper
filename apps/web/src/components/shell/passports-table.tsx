"use client";

import { useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import { ChevronRight, ExternalLink, ShieldCheck } from "lucide-react";
import type { StrategyPassportRecord } from "@temper/core";
import { formatGateStatus, formatHumanDateTime } from "@/lib/ui-labels";
import { playTabTick } from "@/lib/sound";
import { cn } from "@/lib/utils";
import { EASE_OUT } from "@/lib/ease";
import { MotionPagination } from "@/components/motion/pagination";
import { CopyableHash } from "@/components/ui/copyable-hash";

export function PassportsTable({
  passports,
}: {
  passports: StrategyPassportRecord[];
}) {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const pageSize = 5;
  const visible = passports.slice((page - 1) * pageSize, page * pageSize);

  const toggleRow = (id: string) => {
    playTabTick();
    setExpandedId((prev) => (prev === id ? null : id));
  };

  return (
    <div className="space-y-3">
      <div className="overflow-x-auto [scrollbar-width:none]">
        <div className="min-w-[540px] divide-y divide-line">
        {/* Table Header */}
        <div className="grid grid-cols-[minmax(190px,1.5fr)_minmax(96px,0.7fr)_minmax(120px,0.8fr)_auto] items-center gap-4 pb-3 text-xs font-medium text-muted">
          <div className="pl-7">Passport</div>
          <div className="whitespace-nowrap">Pool / TF</div>
          <div className="whitespace-nowrap">SHA-256</div>
          <div className="whitespace-nowrap text-right">Gate</div>
        </div>

        {/* Expandable Rows */}
        {visible.map((p) => {
          const isOpen = expandedId === p.id;
          return (
            <div key={p.id} className="group">
              <div
                role="button"
                tabIndex={0}
                aria-expanded={isOpen}
                onClick={() => toggleRow(p.id)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    toggleRow(p.id);
                  }
                }}
                className={cn(
                  "grid cursor-pointer grid-cols-[minmax(190px,1.5fr)_minmax(96px,0.7fr)_minmax(120px,0.8fr)_auto] items-center gap-4 rounded-control px-1 py-3.5 transition-colors",
                  isOpen ? "bg-surface-2/40" : "hover:bg-surface-2/50"
                )}
              >
                {/* Chevron + Name + compact Sample tag */}
                <div className="flex min-w-0 items-center gap-2.5">
                  <ChevronRight
                    className={cn(
                      "size-4 shrink-0 text-muted transition-transform duration-200 ease-out group-hover:text-fg",
                      isOpen && "rotate-90 text-fg"
                    )}
                    aria-hidden="true"
                  />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="truncate text-sm font-medium text-fg">
                        {p.name}
                      </span>
                      {p.seeded ? (
                        <span className="shrink-0 rounded border border-warn/30 bg-warn-bg/50 px-1 py-[1px] text-[8px] font-caption leading-none tracking-normal text-warn/90">
                          Sample
                        </span>
                      ) : null}
                    </div>
                    <div className="truncate text-[11px] font-caption text-muted">
                      {p.id}
                    </div>
                  </div>
                </div>

                {/* Pool / TF */}
                <div className="whitespace-nowrap text-xs text-fg">
                  {p.ticker} · {p.timeframe}
                </div>

                {/* Shortened Copyable SHA-256 (stops row toggle propagation) */}
                <div className="text-xs text-muted" onClick={(e) => e.stopPropagation()}>
                  <CopyableHash
                    value={p.scriptSha256}
                    head={4}
                    tail={4}
                    label="Copy full strategy SHA-256"
                  />
                </div>

                {/* Gate Status Pill */}
                <div className="whitespace-nowrap text-right">
                  <span
                    className={`inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                      p.gateStatus === "PASS"
                        ? "bg-success-bg text-success"
                        : "bg-danger-bg text-danger"
                    }`}
                  >
                    {formatGateStatus(p.gateStatus)}
                  </span>
                </div>
              </div>

              {/* Smooth Expandable Details & Action Links */}
              <AnimatePresence initial={false}>
                {isOpen ? (
                  <motion.div
                    key={`${p.id}-details`}
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: "auto", opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.22, ease: EASE_OUT }}
                    className="overflow-hidden"
                  >
                    <div className="mb-3 ml-7 mr-1 flex flex-wrap items-center justify-between gap-4 rounded-control border border-line bg-bg-soft p-3.5 text-xs">
                      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-[11px] text-muted">
                        <span className="inline-flex items-center gap-1.5">
                          <span>Pool:</span>
                          <CopyableHash
                            value={p.poolAddress}
                            head={3}
                            tail={3}
                            href={`https://solscan.io/account/${p.poolAddress}`}
                            label="Copy full pool address"
                          />
                        </span>

                        {p.solscanMemoTxSignature ? (
                          <span className="inline-flex items-center gap-1.5">
                            <ShieldCheck className="size-3.5 text-success" />
                            <span>Memo Tx:</span>
                            <CopyableHash
                              value={p.solscanMemoTxSignature}
                              head={4}
                              tail={4}
                              href={`https://solscan.io/tx/${p.solscanMemoTxSignature}`}
                              label="Copy Solana Memo transaction signature"
                            />
                          </span>
                        ) : (
                          <span>Not yet anchored on Solana</span>
                        )}

                        <span>Created {formatHumanDateTime(p.createdAtIso)}</span>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          href={`/passport/${p.id}`}
                          className="inline-flex h-8 items-center gap-1.5 rounded-control bg-accent px-3 text-xs font-medium text-accent-ink transition-colors hover:bg-accent-hover"
                        >
                          Open Public Page
                        </Link>
                        <Link
                          href={`/api/actions/mirror/${p.id}`}
                          target="_blank"
                          className="inline-flex h-8 items-center gap-1.5 rounded-control border border-line bg-surface px-3 text-xs font-medium text-fg transition-colors hover:bg-surface-2"
                        >
                          Solana Blink JSON
                          <ExternalLink className="size-3" />
                        </Link>
                      </div>
                    </div>
                  </motion.div>
                ) : null}
              </AnimatePresence>
            </div>
          );
        })}
        </div>
      </div>

      {passports.length > pageSize && (
        <MotionPagination
          page={page}
          totalItems={passports.length}
          pageSize={pageSize}
          onPageChange={setPage}
        />
      )}
    </div>
  );
}
