"use client";

import Link from "next/link";
import { TemperLogoMark } from "@/components/brand/logo";
import { EquityTokenIcon } from "@/components/marketing/equity-token-icon";

interface FeaturedToken {
  ticker: string;
  mint: string;
}

interface ClosingCtaCardProps {
  sourceTokens: readonly FeaturedToken[];
  settlementTokens: readonly FeaturedToken[];
}

export function ClosingCtaCard({
  sourceTokens,
  settlementTokens,
}: ClosingCtaCardProps) {
  return (
    <section className="bg-bg py-20">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="relative overflow-hidden rounded-[26px] border border-line bg-surface px-6 py-16 text-center text-fg shadow-card sm:px-12 sm:py-24">
          {/* Subtle Electric Blue atmospheric bottom glow */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-64 opacity-40 dark:opacity-75"
            style={{
              background:
                "radial-gradient(ellipse 68% 72% at 50% 106%, rgba(29, 107, 255, 0.28) 0%, rgba(29, 107, 255, 0.08) 44%, transparent 76%)",
            }}
          />

          {/* Centered icon flow strip */}
          <div className="relative z-10 flex flex-wrap items-center justify-center gap-3">
            <div className="flex items-center -space-x-2">
              {sourceTokens.map((token) => (
                <div
                  key={token.mint}
                  className="rounded-full ring-2 ring-surface"
                >
                  <EquityTokenIcon
                    ticker={token.ticker}
                    mint={token.mint}
                    size="sm"
                    className="border-line bg-bg-soft"
                  />
                </div>
              ))}
            </div>

            <span
              aria-hidden="true"
              className="h-px w-5 bg-gradient-to-r from-line via-accent to-line"
            />

            <TemperLogoMark className="size-8 rounded-lg shadow-[0_6px_20px_rgba(29,107,255,0.3)]" />

            <span
              aria-hidden="true"
              className="h-px w-5 bg-gradient-to-r from-line via-success to-line"
            />

            <div className="flex items-center -space-x-2">
              {settlementTokens.map((token) => (
                <div
                  key={token.mint}
                  className="rounded-full ring-2 ring-surface"
                >
                  <EquityTokenIcon
                    ticker={token.ticker}
                    mint={token.mint}
                    size="sm"
                    className="border-line bg-bg-soft"
                  />
                </div>
              ))}
            </div>
          </div>

          <h2 className="relative z-10 mx-auto mt-7 max-w-2xl text-3xl font-medium tracking-[-0.03em] text-fg sm:text-[46px] sm:leading-[1.08]">
            Ship your first gated
            <br />
            equity strategy.
          </h2>

          <p className="relative z-10 mx-auto mt-4 max-w-lg text-sm leading-relaxed text-muted sm:text-base">
            Upload any TradingView Pine Script, pass the 7-point unseen holdout gate,
            and automate two-way swaps behind a non-custodial Solana Risk Firewall. Zero protocol fees.
          </p>

          <div className="relative z-10 mt-8 flex flex-wrap items-center justify-center gap-3">
            <Link
              href="/app/terminal"
              className="inline-flex h-11 items-center rounded-control bg-accent px-6 text-sm font-medium text-accent-ink transition-colors hover:bg-accent-hover"
            >
              Open the terminal
            </Link>
            <Link
              href="/demo"
              className="inline-flex h-11 items-center rounded-control border border-line bg-bg-soft px-6 text-sm font-medium text-fg transition-colors hover:bg-surface-2"
            >
              Try Interactive Demo
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
