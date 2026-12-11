"use client";

import { useState } from "react";
import Link from "next/link";
import { ExternalLink } from "lucide-react";
import type { StrategyPassportRecord } from "@temper/core";
import { formatGateStatus } from "@/lib/ui-labels";
import { MotionPagination } from "@/components/motion/pagination";
import { CopyableHash } from "@/components/ui/copyable-hash";

export function PassportsTable({
  passports,
}: {
  passports: StrategyPassportRecord[];
}) {
  const [page, setPage] = useState(1);
  const pageSize = 5;
  const visible = passports.slice((page - 1) * pageSize, page * pageSize);

  return (
    <div className="space-y-3">
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-line text-xs uppercase text-muted">
            <tr>
              <th className="py-3 pr-4 font-medium">Passport</th>
              <th className="px-4 py-3 font-medium">Pool / TF</th>
              <th className="px-4 py-3 font-medium">SHA-256</th>
              <th className="px-4 py-3 font-medium">Gate</th>
              <th className="py-3 pl-4 text-right font-medium">Links</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {visible.map((p) => (
              <tr key={p.id} className="hover:bg-surface-2/60">
                <td className="py-3.5 pr-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium text-fg">{p.name}</span>
                    {p.seeded ? (
                      <span className="rounded border border-warn/40 bg-warn-bg px-1.5 py-[2px] text-[9px] font-semibold uppercase tracking-wide text-warn">
                        Sample
                      </span>
                    ) : null}
                  </div>
                  <div className="text-[11px] font-caption text-muted">{p.id}</div>
                </td>
                <td className="px-4 py-3.5 text-xs text-fg">
                  {p.ticker} · {p.timeframe}
                </td>
                <td className="px-4 py-3.5 text-xs text-muted">
                  <CopyableHash
                    value={p.scriptSha256}
                    head={4}
                    tail={4}
                    label="Copy full strategy SHA-256"
                  />
                </td>
                <td className="px-4 py-3.5">
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                      p.gateStatus === "PASS"
                        ? "bg-success-bg text-success"
                        : "bg-danger-bg text-danger"
                    }`}
                  >
                    {formatGateStatus(p.gateStatus)}
                  </span>
                </td>
                <td className="py-3.5 pl-4 text-right">
                  <div className="inline-flex items-center gap-3 text-xs">
                    <Link
                      href={`/passport/${p.id}`}
                      className="inline-flex items-center gap-1 font-medium text-link hover:underline"
                    >
                      Public Page
                    </Link>
                    <Link
                      href={`/api/actions/mirror/${p.id}`}
                      target="_blank"
                      className="inline-flex items-center gap-1 text-[11px] text-muted hover:text-fg"
                    >
                      Blink
                      <ExternalLink className="size-3" />
                    </Link>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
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
