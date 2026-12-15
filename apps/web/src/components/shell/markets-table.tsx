"use client";

import { useState } from "react";
import type { XStockPoolConfig } from "@temper/core";
import { MotionPagination } from "@/components/motion/pagination";
import { CopyableHash } from "@/components/ui/copyable-hash";
import { EquityIcon } from "@/components/ui/equity-icon";

function formatUsd(n: number): string {
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000) return `$${(n / 1_000).toFixed(0)}K`;
  return `$${n.toFixed(2)}`;
}

export function MarketsTable({ pools }: { pools: XStockPoolConfig[] }) {
  const [page, setPage] = useState(1);
  const pageSize = 10; // Strictly <= 10 rows per page
  const visible = pools.slice((page - 1) * pageSize, page * pageSize);

  return (
    <div className="space-y-3">
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-line text-xs text-muted">
            <tr>
              <th className="py-3 pr-4 font-semibold">Ticker</th>
              <th className="px-4 py-3 font-semibold">Pair</th>
              <th className="px-4 py-3 font-semibold">Pool Address</th>
              <th className="px-4 py-3 text-right font-semibold">Liquidity</th>
              <th className="py-3 pl-4 text-right font-semibold">24h Volume</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {visible.map((pool) => {
              const isBase58 = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(pool.poolAddress);
              const explorerUrl = `https://solscan.io/account/${pool.poolAddress}`;
              return (
                <tr key={pool.poolAddress} className="hover:bg-surface-2/60">
                  <td className="py-3 pr-4 font-semibold text-fg">
                    <span className="inline-flex items-center gap-2">
                      <EquityIcon ticker={pool.ticker} size={20} />
                      <span className="text-sm font-semibold tracking-tight text-fg">
                        {pool.ticker}
                      </span>
                      <span className="rounded border border-line/70 bg-surface-2/60 px-1.5 py-[2px] text-[9px] font-caption leading-none tracking-wide text-muted">
                        {pool.issuer ?? "xStocks"}
                      </span>
                    </span>
                  </td>
                  <td className="px-4 py-3 font-medium text-muted">{pool.pairLabel}</td>
                  <td className="px-4 py-3 text-xs">
                    <CopyableHash
                      value={pool.poolAddress}
                      head={3}
                      tail={3}
                      href={isBase58 ? explorerUrl : undefined}
                      label={`Copy full ${pool.ticker} pool address`}
                    />
                  </td>
                  <td className="px-4 py-3 text-right font-semibold text-fg tabular-nums">
                    {formatUsd(pool.snapshotLiquidityUsd)}
                  </td>
                  <td className="py-3 pl-4 text-right font-semibold text-success tabular-nums">
                    {formatUsd(pool.snapshotVolume24hUsd)}
                  </td>
                </tr>
              );
            })}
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
