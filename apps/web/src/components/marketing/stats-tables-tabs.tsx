"use client";

import { useState } from "react";
import { Activity, ExternalLink, Info, ShieldCheck } from "lucide-react";
import { MAX_ROWS_PER_PAGE, MotionPagination } from "@/components/motion/pagination";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/motion/tabs";
import type { OnchainPolicyPdaProof, OnchainTxProof } from "@/lib/onchain-proof";

function shortAddr(addr: string, head = 6, tail = 6): string {
  if (addr.length <= head + tail + 3) return addr;
  return `${addr.slice(0, head)}…${addr.slice(-tail)}`;
}

function formatUtc(iso: string | null): string {
  if (!iso) return "Confirmed";
  const d = new Date(iso);
  return d.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "UTC",
    timeZoneName: "short",
  });
}

export function StatsTablesTabs({
  pdas,
  transactions,
  programId,
}: {
  pdas: OnchainPolicyPdaProof[];
  transactions: OnchainTxProof[];
  programId: string;
}) {
  const [activeTab, setActiveTab] = useState("transactions");
  const [pdaPage, setPdaPage] = useState(1);
  const [txPage, setTxPage] = useState(1);

  const visiblePdas = pdas.slice(
    (pdaPage - 1) * MAX_ROWS_PER_PAGE,
    pdaPage * MAX_ROWS_PER_PAGE
  );
  const visibleTxs = transactions.slice(
    (txPage - 1) * MAX_ROWS_PER_PAGE,
    txPage * MAX_ROWS_PER_PAGE
  );

  return (
    <Tabs
      sound
      variant="pill"
      value={activeTab}
      onValueChange={setActiveTab}
      className="space-y-6"
    >
      {/* Center-aligned horizontal tab switch */}
      <div className="flex justify-center">
        <TabsList>
          <TabsTrigger value="transactions" className="gap-1.5 px-4 py-1.5 text-xs">
            <Activity className="size-3.5" aria-hidden="true" />
            <span>Transactions</span>
            <span className="rounded-full bg-bg-soft px-1.5 py-0.5 text-[10px] font-semibold text-muted tabular-nums">
              {transactions.length}
            </span>
          </TabsTrigger>
          <TabsTrigger value="pdas" className="gap-1.5 px-4 py-1.5 text-xs">
            <ShieldCheck className="size-3.5" aria-hidden="true" />
            <span>Deployed PDAs</span>
            <span className="rounded-full bg-bg-soft px-1.5 py-0.5 text-[10px] font-semibold text-muted tabular-nums">
              {pdas.length}
            </span>
          </TabsTrigger>
        </TabsList>
      </div>

      {/* Tab 1: Transactions (max 10 rows per page) */}
      <TabsContent value="transactions">
        <div className="space-y-4">
          <div>
            <h2 className="text-xl font-semibold tracking-[-0.02em] text-fg">
              Temper transactions on Solana Mainnet ({transactions.length}), newest first
            </h2>
            <p className="mt-1 text-xs text-muted">
              Every confirmed transaction interacting with {programId}, linked directly to Solscan.
            </p>
          </div>

          <div className="overflow-x-auto rounded-card border border-line bg-surface shadow-card">
            <table className="w-full min-w-[740px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-line bg-bg-soft/70 text-[11px] font-semibold uppercase tracking-[0.04em] text-muted">
                  <th scope="col" className="px-4 py-3">#</th>
                  <th scope="col" className="px-4 py-3">Transaction</th>
                  <th scope="col" className="px-4 py-3">Signature</th>
                  <th scope="col" className="px-4 py-3">Slot</th>
                  <th scope="col" className="px-4 py-3">Time (UTC)</th>
                  <th scope="col" className="px-4 py-3 text-right">Explorer</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {visibleTxs.map((tx) => (
                  <tr key={tx.signature} className="transition-colors hover:bg-surface-2/60">
                    <td className="px-4 py-3 text-muted tabular-nums">{tx.index}</td>
                    <td className="px-4 py-3 font-medium text-fg">{tx.instruction}</td>
                    <td className="px-4 py-3 text-muted tabular-nums">
                      {shortAddr(tx.signature, 10, 8)}
                    </td>
                    <td className="px-4 py-3 text-muted tabular-nums">
                      {tx.slot.toLocaleString("en-US")}
                    </td>
                    <td className="px-4 py-3 text-muted tabular-nums">
                      {formatUtc(tx.timestampIso)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <a
                        href={tx.solscanUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-medium text-accent-text hover:underline"
                      >
                        View on Solscan
                        <ExternalLink className="size-3" />
                      </a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <MotionPagination
            page={txPage}
            totalItems={transactions.length}
            pageSize={MAX_ROWS_PER_PAGE}
            onPageChange={setTxPage}
          />
        </div>
      </TabsContent>

      {/* Tab 2: Deployed PDAs (max 10 rows per page) */}
      <TabsContent value="pdas">
        <div className="space-y-4">
          <div>
            <h2 className="text-xl font-semibold tracking-[-0.02em] text-fg">
              Deployed PolicyAccount PDAs ({pdas.length})
            </h2>
            <p className="mt-1 text-xs text-muted">
              Decoded live from Solana Mainnet onchain account data via getProgramAccounts.
            </p>
            <div className="mt-3 flex items-start gap-2.5 rounded-control border border-line bg-surface px-3.5 py-2.5 text-xs text-muted shadow-card">
              <Info className="mt-0.5 size-3.5 shrink-0 text-accent-text" aria-hidden="true" />
              <p className="leading-relaxed">
                <strong className="font-semibold text-fg">Onchain PDA status vs. executor bot:</strong>{" "}
                An <strong className="font-semibold text-fg">Active</strong> PDA means the onchain policy account is still authorized on Solana,
                even if its offchain executor (bot) is currently paused or stopped. A PDA only switches to{" "}
                <strong className="font-semibold text-fg">Revoked</strong> when the wallet owner explicitly pauses or revokes it onchain.
              </p>
            </div>
          </div>

          <div className="overflow-x-auto rounded-card border border-line bg-surface shadow-card">
            <table className="w-full min-w-[760px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-line bg-bg-soft/70 text-[11px] font-semibold uppercase tracking-[0.04em] text-muted">
                  <th scope="col" className="px-4 py-3">#</th>
                  <th scope="col" className="px-4 py-3">Policy PDA</th>
                  <th scope="col" className="px-4 py-3">Owner Wallet</th>
                  <th scope="col" className="px-4 py-3">Order / 24h Cap</th>
                  <th scope="col" className="px-4 py-3">Basis Cap</th>
                  <th scope="col" className="px-4 py-3">Executions</th>
                  <th scope="col" className="px-4 py-3">Onchain PDA Status</th>
                  <th scope="col" className="px-4 py-3 text-right">Explorer</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {visiblePdas.map((pda, idx) => (
                  <tr key={pda.pda} className="transition-colors hover:bg-surface-2/60">
                    <td className="px-4 py-3 text-muted tabular-nums">
                      {(pdaPage - 1) * MAX_ROWS_PER_PAGE + idx + 1}
                    </td>
                    <td className="px-4 py-3 font-medium text-fg tabular-nums">
                      {shortAddr(pda.pda, 8, 6)}
                    </td>
                    <td className="px-4 py-3 text-muted tabular-nums">
                      {shortAddr(pda.owner, 6, 4)}
                    </td>
                    <td className="px-4 py-3 text-fg tabular-nums">
                      ${pda.maxOrderUsd.toFixed(2)} / ${pda.dailySpendCapUsd.toFixed(2)}
                    </td>
                    <td className="px-4 py-3 text-muted tabular-nums">
                      ±{pda.maxBasisBps} bps
                    </td>
                    <td className="px-4 py-3 font-semibold text-fg tabular-nums">
                      {pda.totalExecutions}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-col items-start gap-0.5">
                        <span
                          className={
                            pda.paused
                              ? "inline-flex items-center rounded-full bg-warn-bg px-2.5 py-0.5 text-[11px] font-semibold text-warn"
                              : "inline-flex items-center rounded-full bg-success-bg px-2.5 py-0.5 text-[11px] font-semibold text-success"
                          }
                        >
                          {pda.paused ? "PDA Revoked" : "PDA Active"}
                        </span>
                        {!pda.paused && (
                          <span className="text-[10px] text-muted-soft">
                            Bot may be paused
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <a
                        href={pda.solscanUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-medium text-accent-text hover:underline"
                      >
                        View on Solscan
                        <ExternalLink className="size-3" />
                      </a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <MotionPagination
            page={pdaPage}
            totalItems={pdas.length}
            pageSize={MAX_ROWS_PER_PAGE}
            onPageChange={setPdaPage}
          />
        </div>
      </TabsContent>
    </Tabs>
  );
}
