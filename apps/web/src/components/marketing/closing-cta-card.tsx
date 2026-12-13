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

const STREAKS = [
  { top: "14%", left: "12%", delay: "0s", duration: "6.4s" },
  { top: "24%", left: "78%", delay: "1.8s", duration: "5.8s" },
  { top: "52%", left: "22%", delay: "3.1s", duration: "7.2s" },
  { top: "38%", left: "64%", delay: "0.9s", duration: "6.1s" },
  { top: "68%", left: "84%", delay: "2.4s", duration: "6.8s" },
  { top: "18%", left: "44%", delay: "4.0s", duration: "5.5s" },
];

export function ClosingCtaCard({
  sourceTokens,
  settlementTokens,
}: ClosingCtaCardProps) {
  return (
    <section className="bg-bg py-20">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="relative overflow-hidden rounded-[26px] border border-white/10 bg-[#0b0b0f] px-6 py-16 text-center text-white shadow-[0_28px_72px_rgba(0,0,0,0.34)] sm:px-12 sm:py-24">
          {/* Electric Blue atmospheric bottom glow */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-72"
            style={{
              background:
                "radial-gradient(ellipse 68% 72% at 50% 106%, rgba(29, 107, 255, 0.42) 0%, rgba(29, 107, 255, 0.14) 44%, transparent 76%)",
            }}
          />

          {/* Subtle diagonal light-streak meteors */}
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
            {STREAKS.map((streak, idx) => (
              <span
                key={idx}
                className="temper-meteor-streak"
                style={{
                  top: streak.top,
                  left: streak.left,
                  animationDelay: streak.delay,
                  animationDuration: streak.duration,
                }}
              />
            ))}
          </div>

          {/* Centered icon flow strip */}
          <div className="relative z-10 flex flex-wrap items-center justify-center gap-3">
            <div className="flex items-center -space-x-2">
              {sourceTokens.map((token) => (
                <div
                  key={token.mint}
                  className="rounded-full ring-2 ring-[#0b0b0f]"
                >
                  <EquityTokenIcon
                    ticker={token.ticker}
                    mint={token.mint}
                    size="sm"
                    className="border-white/15 bg-[#16161c]"
                  />
                </div>
              ))}
            </div>

            <span
              aria-hidden="true"
              className="h-px w-5 bg-gradient-to-r from-white/20 via-[#5b9cf6] to-white/20"
            />

            <TemperLogoMark className="size-8 rounded-lg shadow-[0_0_24px_rgba(29,107,255,0.45)]" />

            <span
              aria-hidden="true"
              className="h-px w-5 bg-gradient-to-r from-white/20 via-[#16c784] to-white/20"
            />

            <div className="flex items-center -space-x-2">
              {settlementTokens.map((token) => (
                <div
                  key={token.mint}
                  className="rounded-full ring-2 ring-[#0b0b0f]"
                >
                  <EquityTokenIcon
                    ticker={token.ticker}
                    mint={token.mint}
                    size="sm"
                    className="border-white/15 bg-[#16161c]"
                  />
                </div>
              ))}
            </div>
          </div>

          <h2 className="relative z-10 mx-auto mt-7 max-w-2xl text-3xl font-medium tracking-[-0.03em] text-white sm:text-[46px] sm:leading-[1.08]">
            Ship your first gated
            <br />
            equity strategy.
          </h2>

          <p className="relative z-10 mx-auto mt-4 max-w-lg text-sm leading-relaxed text-[#a1a1aa] sm:text-base">
            Paste any TradingView Pine Script, pass the 7-point unseen holdout gate,
            and execute behind an on-chain Solana Risk Firewall. No account, no custody.
          </p>

          <div className="relative z-10 mt-8 flex flex-wrap items-center justify-center gap-3">
            <Link
              href="/app"
              className="inline-flex h-11 items-center justify-center rounded-control bg-accent px-6 text-sm font-medium text-accent-ink shadow-[0_8px_28px_rgba(29,107,255,0.38)] transition-colors hover:bg-accent-hover"
            >
              Open the terminal
            </Link>
            <Link
              href="/demo"
              className="inline-flex h-11 items-center justify-center rounded-control border border-white/15 bg-white/5 px-6 text-sm font-medium text-white transition-colors hover:bg-white/10"
            >
              Try Interactive Demo
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
