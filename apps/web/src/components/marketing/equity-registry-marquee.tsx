"use client";

import Link from "next/link";
import { EquityTokenIcon } from "@/components/marketing/equity-token-icon";
import { cn } from "@/lib/utils";

export interface MarqueeEquityItem {
  ticker: string;
  pairLabel: string;
  poolAddress: string;
  issuer: string;
  mint?: string;
}

interface EquityRegistryMarqueeProps {
  items: readonly MarqueeEquityItem[];
}

function splitIntoThreeRows(items: readonly MarqueeEquityItem[]) {
  const row1: MarqueeEquityItem[] = [];
  const row2: MarqueeEquityItem[] = [];
  const row3: MarqueeEquityItem[] = [];
  items.forEach((item, idx) => {
    if (idx % 3 === 0) row1.push(item);
    else if (idx % 3 === 1) row2.push(item);
    else row3.push(item);
  });
  return [row1, row2, row3] as const;
}

function MarqueeRow({
  items,
  direction,
  durationSec,
}: {
  items: readonly MarqueeEquityItem[];
  direction: "left" | "right";
  durationSec: number;
}) {
  return (
    <div className="temper-marquee-mask group relative flex overflow-hidden py-1">
      <div
        className={cn(
          "flex w-max shrink-0 items-center gap-3 pr-3",
          direction === "left" ? "temper-marquee-left" : "temper-marquee-right"
        )}
        style={{ animationDuration: `${durationSec}s` }}
      >
        {[0, 1].map((copyIdx) => (
          <div
            key={copyIdx}
            className="flex shrink-0 items-center gap-3"
            aria-hidden={copyIdx === 1}
          >
            {items.map((pool) => (
              <Link
                key={`${copyIdx}-${pool.poolAddress}`}
                href={`/app/backtester?pool=${encodeURIComponent(pool.poolAddress)}`}
                tabIndex={copyIdx === 1 ? -1 : undefined}
                className="flex min-w-[205px] items-center gap-3 rounded-control border border-line bg-surface px-3.5 py-2.5 transition-colors hover:border-accent/45 hover:bg-surface-2"
              >
                <EquityTokenIcon ticker={pool.ticker} mint={pool.mint} size="md" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-xs font-medium text-fg">
                      {pool.ticker}
                    </span>
                    <span className="shrink-0 text-[10px] text-muted-soft">
                      {pool.issuer}
                    </span>
                  </div>
                  <div className="mt-0.5 truncate text-[11px] text-muted">
                    {pool.pairLabel}
                  </div>
                </div>
              </Link>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

export function EquityRegistryMarquee({ items }: EquityRegistryMarqueeProps) {
  const [row1, row2, row3] = splitIntoThreeRows(items);

  return (
    <div className="mt-7 space-y-2.5">
      {/* Row 1: moves left */}
      <MarqueeRow items={row1} direction="left" durationSec={46} />
      {/* Row 2: moves right */}
      <MarqueeRow items={row2} direction="right" durationSec={52} />
      {/* Row 3: moves left */}
      <MarqueeRow items={row3} direction="left" durationSec={49} />
    </div>
  );
}
