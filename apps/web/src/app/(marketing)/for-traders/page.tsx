import type { Metadata } from "next";
import Link from "next/link";
import {
  AlertTriangle,
  ShieldCheck,
  Clock,
  Sliders,
  FileCheck2,
  Scale,
} from "lucide-react";

const COMPARISON_ROWS = [
  {
    dimension: "Weekend / Overnight Equity Hours",
    naive: "Trades 24/7 into thin weekend CLMM ticks with wide basis drift.",
    temper: "3-line US session & volume floor guard blocks off-hours fills automatically.",
  },
  {
    dimension: "Lookahead & Repainting",
    naive: "Hidden request.security() or close[0] leaks inflate historical Sharpe.",
    temper: "7-rule static AST linter flags lookahead & repainting before replay.",
  },
  {
    dimension: "Out-of-Sample Validation",
    naive: "Single in-sample backtest encourages curve-fitting to recent rallies.",
    temper: "Strict 70% train / 30% unseen holdout split enforced by 7-Point Gate.",
  },
  {
    dimension: "CLMM Slippage & Basis",
    naive: "Fixed 0.05% commission ignores real pool depth and USD peg divergence.",
    temper: "Live Raydium CLMM depth curve + ±75 bps basis cap + $250K liquidity floor.",
  },
  {
    dimension: "Execution Auditability",
    naive: "Unlinked manual clicks with no proof of which script version ran.",
    temper: "SHA-256 Strategy Passport bound on-chain via SPL Memo v2 on Jupiter v6.",
  },
];

export const metadata: Metadata = {
  title: "For Traders",
  description:
    "Why 24/7 Solana tokenized equity strategies bleed and how Temper's 7-Point Gate, CLMM depth sizer, and Strategy Passports stop it.",
};

export default function ForTradersPage() {
  return (
    <div className="bg-bg text-fg">
      {/* Header */}
      <section className="border-b border-line py-16 sm:py-20">
        <div className="mx-auto max-w-5xl px-4 sm:px-6">
          <p className="text-xs font-medium uppercase tracking-widest text-muted">
            For Traders
          </p>
          <h1 className="mt-3 max-w-3xl text-3xl font-semibold tracking-tight text-fg sm:text-5xl sm:leading-[1.08]">
            Why 24/7 Solana equity strategies bleed — and how Temper stops it.
          </h1>
          <p className="mt-4 max-w-2xl text-base leading-relaxed text-muted">
            Tokenized stocks trade continuously on Raydium CLMM pools while Nasdaq and NYSE
            are closed 70% of the week. Temper turns Pine Script ideas into risk-gated
            execution pipelines engineered for that exact microstructure.
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            <Link
              href="/demo"
              className="inline-flex items-center gap-2 rounded-full bg-accent px-5 py-2.5 text-sm font-medium text-accent-ink transition-opacity hover:opacity-90"
            >
              Compare Naive vs. Guarded Live
            </Link>
            <Link
              href="/app"
              className="inline-flex items-center gap-2 rounded-full border border-line bg-surface px-5 py-2.5 text-sm font-medium text-fg transition-colors hover:bg-bg"
            >
              Open Terminal
            </Link>
          </div>
        </div>
      </section>

      {/* 3 Core Microstructure Edges */}
      <section className="border-b border-line py-16">
        <div className="mx-auto max-w-5xl px-4 sm:px-6">
          <div className="grid gap-5 md:grid-cols-3">
            <div className="min-w-0 rounded-xl border border-line bg-surface p-6 shadow-card">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-line bg-bg">
                <Clock className="h-4 w-4 text-fg" />
              </div>
              <h2 className="mt-4 text-base font-semibold text-fg">
                The 3-Line Session Guard
              </h2>
              <p className="mt-2 text-xs leading-relaxed text-muted">
                Restricting entries to regular US market hours (13:00–22:00 UTC, Mon–Fri)
                paired with a 20-bar volume floor avoids the weekend liquidity vacuum where
                tokenized equities drift widest from spot.
              </p>
              <pre className="mt-4 overflow-x-auto rounded-lg border border-line bg-bg p-3 text-[11px] text-muted">
{`is_us_session = dayofweek >= 2 and dayofweek <= 6 and hour >= 13 and hour < 22
vol_ok = volume >= ta.sma(volume, 20) * 0.35
can_trade = is_us_session and vol_ok`}
              </pre>
            </div>

            <div className="min-w-0 rounded-xl border border-line bg-surface p-6 shadow-card">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-line bg-bg">
                <Sliders className="h-4 w-4 text-fg" />
              </div>
              <h2 className="mt-4 text-base font-semibold text-fg">
                CLMM Depth &amp; Auto-TWAP
              </h2>
              <p className="mt-2 text-xs leading-relaxed text-muted">
                Before routing a single USDC, Temper models your order size against live
                Raydium CLMM liquidity. If estimated impact exceeds your threshold, it
                surfaces a sliced TWAP schedule instead of slamming the book.
              </p>
              <div className="mt-4 space-y-2 rounded-lg border border-line bg-bg p-3 text-xs">
                <div className="flex justify-between">
                  <span className="text-muted">Pool Depth Floor</span>
                  <span className="font-medium text-fg">$250,000</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted">Max Basis Spread</span>
                  <span className="font-medium text-fg">±75 bps</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted">Execution Router</span>
                  <span className="font-medium text-fg">Jupiter v6</span>
                </div>
              </div>
            </div>

            <div className="min-w-0 rounded-xl border border-line bg-surface p-6 shadow-card">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-line bg-bg">
                <FileCheck2 className="h-4 w-4 text-fg" />
              </div>
              <h2 className="mt-4 text-base font-semibold text-fg">
                Cryptographic Strategy Passport
              </h2>
              <p className="mt-2 text-xs leading-relaxed text-muted">
                Passing the 7-Point Gate mints a deterministic SHA-256 Strategy Passport
                summarizing holdout return, drawdown, and exact code hash. Every live swap
                embeds that digest into Solana via SPL Memo v2.
              </p>
              <pre className="mt-4 overflow-x-auto whitespace-pre-wrap break-all rounded-lg border border-line bg-bg p-3 text-[11px] text-muted">
                {`{"v":2,"app":"temper","gate":"PASS","sha":"a9f4...c12e","bps":14.2}`}
              </pre>
            </div>
          </div>
        </div>
      </section>

      {/* Side-by-Side Comparison Table */}
      <section className="border-b border-line py-16">
        <div className="mx-auto max-w-5xl px-4 sm:px-6">
          <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-widest text-muted">
            <Scale className="h-3.5 w-3.5" />
            Workflow Comparison
          </div>
          <h2 id="workflow-comparison-heading" className="mt-2 text-2xl font-semibold tracking-tight text-fg">
            Naive Backtest vs. Temper Gate
          </h2>

          <div
            tabIndex={0}
            role="region"
            aria-labelledby="workflow-comparison-heading"
            className="mt-6 overflow-x-auto rounded-xl border border-line bg-surface shadow-card"
          >
            <table className="w-full text-left text-sm">
              <caption className="sr-only">
                Comparison between a naive 24/7 Pine Script backtest and the Temper gated pipeline
              </caption>
              <thead className="border-b border-line bg-bg/60 text-xs uppercase tracking-wider text-muted">
                <tr>
                  <th scope="col" className="px-5 py-3.5 font-medium">Dimension</th>
                  <th scope="col" className="px-5 py-3.5 font-medium">
                    <span className="inline-flex items-center gap-1.5">
                      <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                      Naive 24/7 Script
                    </span>
                  </th>
                  <th scope="col" className="px-5 py-3.5 font-medium text-fg">
                    <span className="inline-flex items-center gap-1.5">
                      <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                      Temper Gated Pipeline
                    </span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {COMPARISON_ROWS.map((row) => (
                  <tr key={row.dimension} className="align-top">
                    <th scope="row" className="px-5 py-4 font-medium text-fg">
                      {row.dimension}
                    </th>
                    <td className="px-5 py-4 text-xs leading-relaxed text-muted">
                      {row.naive}
                    </td>
                    <td className="px-5 py-4 text-xs leading-relaxed text-muted">
                      {row.temper}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="py-16">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-4 px-4 sm:px-6">
          <div>
            <h2 className="text-xl font-semibold text-fg">
              Ready to audit your own Pine Script?
            </h2>
            <p className="mt-1 text-sm text-muted">
              Run the full linter and 70/30 unseen holdout replay right in the browser.
            </p>
          </div>
          <Link
            href="/app"
            className="inline-flex items-center gap-2 rounded-full bg-accent px-5 py-2.5 text-sm font-medium text-accent-ink transition-opacity hover:opacity-90"
          >
            Open Temper Terminal
          </Link>
        </div>
      </section>
    </div>
  );
}
