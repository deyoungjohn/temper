import type { Metadata } from "next";
import Link from "next/link";
import { PlayCircle } from "lucide-react";
import { VERIFIED_XSTOCKS_POOLS, MarketDataClient } from "@temper/core";
import { PineTerminal } from "@/components/PineTerminal";
import { DemoWorkspace } from "@/components/marketing/demo-workspace";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Interactive Demo",
  description:
    "Try Temper's Automated Trading Terminal and real Pine Script v5 Backtester on Solana tokenized equities — zero wallet required.",
};

export default async function DemoPage() {
  const md = new MarketDataClient();
  const primaryPools = [...VERIFIED_XSTOCKS_POOLS];
  const defaultPool = primaryPools[0]!;

  const [basis, bars] = await Promise.all([
    md.getBasisSnapshot(defaultPool.poolAddress),
    md.getPoolOhlcv(defaultPool.poolAddress, "1h"),
  ]);

  return (
    <div className="bg-bg text-fg">
      <section className="border-b border-line py-10 sm:py-12">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="max-w-2xl">
              <div className="inline-flex items-center gap-2 rounded-full border border-line bg-surface px-3 py-1 text-[11px] font-medium text-muted">
                <PlayCircle className="h-3.5 w-3.5 text-fg" />
                Zero-Setup Interactive Sandbox · No Wallet Required
              </div>
              <h1 className="mt-3 text-3xl font-semibold tracking-tight text-fg sm:text-4xl">
                Try the Temper Terminal &amp; Pine Backtester
              </h1>
              <p className="mt-2 text-sm leading-relaxed text-muted">
                Walk through the full non-custodial Policy PDA terminal with simulated fast-forwarded bot fills,
                or switch to the real off-thread Pine Script v5 backtester against live Solana tokenized equity pools.
              </p>
            </div>
            <Link
              href="/app"
              className="inline-flex items-center gap-1.5 rounded-full bg-accent px-4 py-2 text-xs font-medium text-accent-ink transition-opacity hover:opacity-90"
            >
              Open Full App Shell
            </Link>
          </div>
        </div>
      </section>

      <section className="py-10">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <DemoWorkspace
            backtesterSlot={
              <PineTerminal
                pools={primaryPools}
                initialPoolAddress={defaultPool.poolAddress}
                initialBars={bars}
                initialBasis={basis}
              />
            }
          />
        </div>
      </section>
    </div>
  );
}
