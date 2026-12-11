"use client";

import { useState } from "react";
import type { XStockPoolConfig } from "@temper/core";
import { MotionPagination } from "@/components/motion/pagination";

function formatUsd(n: number): string {
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000) return `$${(n / 1_000).toFixed(0)}K`;
  return `$${n.toFixed(2)}`;
}

export function MarketsTable({ pools }: { pools: XStockPoolConfig[] }) {
  const [page, setPage] = useState(1);
  const pageSize = 5; // Strictly <= 10 rows per page
  const visible = pools.slice((page - 1) * pageSize, page * pageSize);

  return (
    <div className="space-y-3">
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-line text-xs uppercase text-muted">
            <tr>
              <th className="py-3 pr-4 font-medium">Ticker</th>
              <th className="px-4 py-3 font-medium">Pair</th>
              <th className="px-4 py-3 font-medium">Pool Address</th>
              <th className="px-4 py-3 text-right font-medium">Liquidity</th>
              <th className="py-3 pl-4 text-right font-medium">24h Volume</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {visible.map((pool) => (
              <tr key={pool.poolAddress} className="hover:bg-surface-2/60">
                <td className="py-3 pr-4 font-mono font-semibold text-fg">
                  <span className="inline-flex items-center gap-2">
                    <span className="h-2 w-2 rounded-full bg-success" />
                    {pool.ticker}
                    <span className="rounded-full border border-line bg-surface-2 px-1.5 py-0.5 font-sans text-[10px] font-medium text-muted">
                      {pool.category === "solana" ? "Solana" : "xStocks"}
                    </span>
                  </span>
                </td>
                <td className="px-4 py-3 text-muted">{pool.pairLabel}</td>
                <td className="px-4 py-3 font-mono text-xs text-muted">
                  {pool.poolAddress}
                </td>
                <td className="px-4 py-3 text-right font-mono text-fg tabular-nums">
                  {formatUsd(pool.snapshotLiquidityUsd)}
                </td>
                <td className="py-3 pl-4 text-right font-mono text-success tabular-nums">
                  {formatUsd(pool.snapshotVolume24hUsd)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <MotionPagination
        page={page}
        totalItems={pools.length}
        pageSize={pageSize}
        onPageChange={setPage}
      />
    </div>
  );
}
