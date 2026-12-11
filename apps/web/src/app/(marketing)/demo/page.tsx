import type { Metadata } from "next";
import Link from "next/link";
import { PlayCircle } from "lucide-react";
import { VERIFIED_XSTOCKS_POOLS, MarketDataClient } from "@temper/core";
import { PineTerminal } from "@/components/PineTerminal";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Live Demo",
  description: "Interactive Pine Script v5 replay comparing naive 24/7 execution vs. US-session guarded Solana xStocks strategies.",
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
      <section className="border-b border-line py-12">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="max-w-2xl">
              <div className="inline-flex items-center gap-2 rounded-full border border-line bg-surface px-3 py-1 text-[11px] font-medium text-muted">
                <PlayCircle className="h-3.5 w-3.5 text-fg" />
                Zero-Setup Interactive Sandbox · No Wallet Required
              </div>
              <h1 className="mt-3 text-3xl font-semibold tracking-tight text-fg sm:text-4xl">
                Run a Real Pine Script Against Solana &amp; xStocks Pools
              </h1>
              <p className="mt-2 text-sm leading-relaxed text-muted">
                Switch between the Naive 24/7 preset and the US-Session Guarded preset below,
                inspect static linter diagnostics, and run the 7-Point Pre-Flight Gate live
                in your browser.
              </p>
            </div>
            <Link
              href="/app"
              className="inline-flex items-center gap-1.5 rounded-full bg-accent px-4 py-2 text-xs font-medium text-accent-ink transition-opacity hover:opacity-90"
            >
              Open Full App Shell
            </Link>
          </div>

          {/* 3-Step Guided Bar */}
          <div className="mt-6 grid gap-3 sm:grid-cols-3">
            {[
              {
                step: "1",
                title: "Select a Preset or Edit Pine",
                desc: "Start with the Naive 24/7 Crossover or switch to the US-Session Guarded strategy.",
              },
              {
                step: "2",
                title: "Run Off-Thread Replay",
                desc: "Inspect 70% train vs. 30% unseen holdout curves and Raydium CLMM basis drift.",
              },
              {
                step: "3",
                title: "Evaluate 7-Point Gate",
                desc: "See how session guards unlock GATE_PASS and enable the pre-trade Risk Firewall.",
              },
            ].map((item) => (
              <div
                key={item.step}
                className="flex items-start gap-3 rounded-xl border border-line bg-surface p-4 shadow-card"
              >
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-accent font-mono text-xs font-semibold text-accent-ink">
                  {item.step}
                </span>
                <div>
                  <div className="text-xs font-semibold text-fg">{item.title}</div>
                  <p className="mt-0.5 text-[11px] leading-relaxed text-muted">
                    {item.desc}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="py-10">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <PineTerminal
            pools={primaryPools}
            initialPoolAddress={defaultPool.poolAddress}
            initialBars={bars}
            initialBasis={basis}
          />
        </div>
      </section>
    </div>
  );
}
