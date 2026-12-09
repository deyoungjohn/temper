import Link from "next/link";
import {
  ArrowRight,
  ShieldCheck,
  FileCode2,
  Activity,
  GitBranch,
  Lock,
  Layers,
  Terminal,
  Cpu,
  CheckCircle2,
} from "lucide-react";
import { VERIFIED_XSTOCKS_POOLS } from "@temper/core";
import { FaqAccordion } from "@/components/marketing/faq-accordion";

const HERO_ORBS = [
  { ticker: "NVDAx", pos: "left-[4%] top-[16%]", delay: "0s" },
  { ticker: "TSLAx", pos: "left-[11%] top-[52%]", delay: "0.2s" },
  { ticker: "SPYx", pos: "left-[18%] top-[28%]", delay: "0.4s" },
  { ticker: "AAPLx", pos: "right-[17%] top-[24%]", delay: "0.1s" },
  { ticker: "CRCLx", pos: "right-[9%] top-[50%]", delay: "0.3s" },
  { ticker: "GOOGLx", pos: "right-[4%] top-[18%]", delay: "0.5s" },
];

const HERO_METRICS = [
  { label: "Verified CLMM Pools", value: "10", detail: "Raydium xStocks · Ondo excluded" },
  { label: "Pre-Flight Gate", value: "7-Point", detail: "30% unseen holdout · SHA-256 bound" },
  { label: "Risk Firewall", value: "±75 bps", detail: "Basis cap · $250K pool depth floor" },
];

const STRIP_METRICS = [
  { value: "7", label: "Static Linter Rules" },
  { value: "30%", label: "Unseen Holdout Split" },
  { value: "±75 bps", label: "Max Basis Tolerance" },
  { value: "$250K", label: "CLMM Depth Floor" },
  { value: "0", label: "Custom Anchor Programs" },
];

const BENTO_FEATURES = [
  {
    icon: FileCode2,
    title: "Static Pine Forensics",
    description:
      "Detects lookahead bias, non-standard repainting charts, future bar references, and missing session guards before a single trade is simulated.",
  },
  {
    icon: Cpu,
    title: "Off-Thread Worker Replay",
    description:
      "Runs OpenPineScript inside a dedicated Web Worker with deterministic bar-by-bar execution, keeping the terminal responsive at 60fps.",
  },
  {
    icon: ShieldCheck,
    title: "7-Point Pre-Flight Gate",
    description:
      "Splits live OHLCV into 70% training and 30% unseen holdout. Any script that fails holdout Sharpe, drawdown, or trade count stays blocked.",
  },
  {
    icon: Activity,
    title: "Basis & CLMM Depth Guard",
    description:
      "Continuously measures on-chain pool mid-price against global reference prices and models concentrated liquidity slippage before routing.",
  },
  {
    icon: Lock,
    title: "Deterministic Risk Firewall",
    description:
      "Enforces mint allowlists, notional caps, daily kill-switches, and slippage limits on every Jupiter v6 quote with zero custodial custody.",
  },
  {
    icon: GitBranch,
    title: "SPL Memo v2 Audit Trail",
    description:
      "Every live order attaches a compact JSON memo binding the exact strategy SHA-256 hash, gate verdict, and basis snapshot on-chain.",
  },
];

const FAQ_ITEMS = [
  {
    question: "Does Temper require connecting a wallet to test a strategy?",
    answer:
      "No. You can run static Pine Script forensics, execute off-thread 70/30 replay, inspect live Raydium CLMM depth, and evaluate the 7-Point Pre-Flight Gate in the interactive demo or terminal with zero wallet connection.",
  },
  {
    question: "Why does Temper reject naive 24/7 equity scripts?",
    answer:
      "Tokenized equities trade 24/7 on Solana while primary US equity venues close overnight and on weekends. Without a US regular-session filter, weekend CLMM thinness and basis drift create hidden slippage that naive backtests ignore.",
  },
  {
    question: "Are any funds held in a Temper smart contract?",
    answer:
      "Never. Temper uses zero custom Anchor programs. All swaps route directly through audited Jupiter v6 aggregators and Raydium CLMM pools, with an optional SPL Memo v2 instruction for immutable auditability.",
  },
  {
    question: "What happens if I edit a single line of Pine Script after passing the gate?",
    answer:
      "The Pre-Flight Gate binds its verdict to the exact SHA-256 digest of your script, pool address, timeframe, and threshold configuration. Editing any character invalidates the prior pass until you re-evaluate.",
  },
  {
    question: "Which tokenized equity pools are supported?",
    answer:
      "Temper maintains a curated registry of 10 verified Raydium CLMM xStocks pools (NVDAx, TSLAx, SPYx, AAPLx, CRCLx, GOOGLx, METAx, QQQx, AMZNx, MSFTx) with live on-chain telemetry.",
  },
];

export default function LandingPage() {
  const primaryPools = VERIFIED_XSTOCKS_POOLS.filter((p) => p.tier === "primary");

  return (
    <div className="bg-bg text-fg">
      {/* 1. HERO SECTION */}
      <section className="relative overflow-hidden border-b border-line pb-20 pt-16 sm:pt-24">
        {/* Subtle monochrome radial halo */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 mx-auto h-[520px] max-w-5xl rounded-full opacity-[0.06] blur-3xl"
          style={{
            background:
              "radial-gradient(circle at 50% 35%, var(--text) 0%, transparent 70%)",
          }}
        />

        {/* Floating monochrome ticker orbs (desktop) */}
        <div aria-hidden="true" className="pointer-events-none hidden lg:block">
          {HERO_ORBS.map((orb) => (
            <div
              key={orb.ticker}
              className={`absolute ${orb.pos} flex items-center gap-2 rounded-full border border-line bg-surface/80 px-3.5 py-1.5 text-[11px] font-mono font-medium text-muted shadow-card backdrop-blur-sm`}
            >
              <span className="h-1.5 w-1.5 rounded-full bg-fg" />
              {orb.ticker}
            </div>
          ))}
        </div>

        <div className="relative mx-auto max-w-4xl px-4 text-center sm:px-6">
          <div className="inline-flex items-center gap-2 rounded-full border border-line bg-surface px-3.5 py-1 text-[11px] font-medium tracking-wide text-muted shadow-card">
            <span className="h-1.5 w-1.5 rounded-full bg-fg" />
            Solana xStocks · Pine Script Forensics &amp; Risk Terminal
          </div>

          <h1 className="mt-6 text-4xl font-semibold tracking-tight text-fg sm:text-6xl sm:leading-[1.06]">
            Stress-test Pine Script
            <br />
            <span className="text-muted">before Solana capital moves.</span>
          </h1>

          <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-muted sm:text-lg">
            Static lookahead forensics, 70/30 unseen-holdout replay, and a deterministic
            pre-trade Risk Firewall built specifically for 24/7 tokenized equity pools.
          </p>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <Link
              href="/demo"
              className="inline-flex items-center gap-2 rounded-full bg-accent px-6 py-3 text-sm font-medium text-accent-ink shadow-card transition-opacity hover:opacity-90"
            >
              Try Interactive Demo
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="/app"
              className="inline-flex items-center gap-2 rounded-full border border-line bg-surface px-6 py-3 text-sm font-medium text-fg transition-colors hover:bg-bg"
            >
              <Terminal className="h-4 w-4" />
              Open Terminal
            </Link>
          </div>

          {/* 3 Floating Metric Cards */}
          <div className="mx-auto mt-14 grid max-w-3xl gap-3 text-left sm:grid-cols-3">
            {HERO_METRICS.map((m) => (
              <div
                key={m.label}
                className="rounded-xl border border-line bg-surface p-5 shadow-card"
              >
                <div className="text-[11px] font-medium uppercase tracking-wider text-muted">
                  {m.label}
                </div>
                <div className="mt-2 font-mono text-2xl font-semibold tracking-tight text-fg">
                  {m.value}
                </div>
                <div className="mt-1 text-xs text-muted">{m.detail}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 2. CONCENTRIC PIPELINE / ARCHITECTURE FLOW */}
      <section className="border-b border-line py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="mx-auto max-w-2xl text-center">
            <p className="text-xs font-medium uppercase tracking-widest text-muted">
              Execution Pipeline
            </p>
            <h2 className="mt-2 text-2xl font-semibold tracking-tight text-fg sm:text-3xl">
              Four deterministic gates between code and chain.
            </h2>
            <p className="mt-3 text-sm text-muted">
              Every strategy passes through static analysis, unseen-holdout replay, live
              basis verification, and firewall checks before a quote is ever signed.
            </p>
          </div>

          <div className="mt-12 grid gap-4 md:grid-cols-4">
            {[
              {
                step: "01",
                title: "Pine AST Linter",
                desc: "Catches repainting, lookahead leaks, and missing US session guards in milliseconds.",
                tag: "7 Rules",
              },
              {
                step: "02",
                title: "70/30 Worker Replay",
                desc: "Simulates fills off-thread on live Raydium OHLCV with explicit slippage & basis fees.",
                tag: "Unseen Holdout",
              },
              {
                step: "03",
                title: "7-Point Gate",
                desc: "Hashes source + thresholds into a SHA-256 Strategy Passport required for execution.",
                tag: "Cryptographic Bind",
              },
              {
                step: "04",
                title: "Risk Firewall + Memo",
                desc: "Verifies ±75 bps basis cap & $250K depth floor, then routes Jupiter v6 + SPL Memo v2.",
                tag: "Non-Custodial",
              },
            ].map((stage) => (
              <div
                key={stage.step}
                className="relative flex flex-col justify-between rounded-xl border border-line bg-surface p-5 shadow-card"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-semibold text-muted">
                      STAGE {stage.step}
                    </span>
                    <span className="rounded-full border border-line bg-bg px-2 py-0.5 text-[10px] font-medium text-muted">
                      {stage.tag}
                    </span>
                  </div>
                  <h3 className="mt-4 text-base font-semibold text-fg">{stage.title}</h3>
                  <p className="mt-2 text-xs leading-relaxed text-muted">{stage.desc}</p>
                </div>
                <div className="mt-5 flex items-center gap-1.5 text-[11px] font-medium text-muted">
                  <CheckCircle2 className="h-3.5 w-3.5 text-fg" />
                  Enforced in code
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 3. 5-METRIC CENTERED STRIP */}
      <section className="border-b border-line bg-surface/50 py-14">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="grid grid-cols-2 gap-6 text-center sm:grid-cols-3 lg:grid-cols-5">
            {STRIP_METRICS.map((item) => (
              <div key={item.label} className="space-y-1">
                <div className="font-mono text-2xl font-semibold tracking-tight text-fg sm:text-3xl">
                  {item.value}
                </div>
                <div className="text-xs text-muted">{item.label}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 4. WHY TEMPER (2-COL INTRO + 2x3 BENTO GRID) */}
      <section className="border-b border-line py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="grid gap-10 lg:grid-cols-12">
            <div className="lg:col-span-4">
              <p className="text-xs font-medium uppercase tracking-widest text-muted">
                Why Temper
              </p>
              <h2 className="mt-2 text-2xl font-semibold tracking-tight text-fg sm:text-3xl">
                Built for the realities of 24/7 tokenized equities.
              </h2>
              <p className="mt-4 text-sm leading-relaxed text-muted">
                Standard TradingView backtests assume infinite liquidity, zero basis spread,
                and continuous equity markets. Temper surfaces weekend CLMM drag and blocks
                overfit scripts before they touch mainnet.
              </p>
              <Link
                href="/for-traders"
                className="mt-6 inline-flex items-center gap-1.5 text-sm font-medium text-fg underline-offset-4 hover:underline"
              >
                Read the trader breakdown
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:col-span-8">
              {BENTO_FEATURES.map((feat) => {
                const Icon = feat.icon;
                return (
                  <div
                    key={feat.title}
                    className="rounded-xl border border-line bg-surface p-5 shadow-card"
                  >
                    <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-line bg-bg text-fg">
                      <Icon className="h-4 w-4" />
                    </div>
                    <h3 className="mt-4 text-sm font-semibold text-fg">{feat.title}</h3>
                    <p className="mt-1.5 text-xs leading-relaxed text-muted">
                      {feat.description}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* 5. VERIFIED XSTOCKS UNIVERSE STRIP */}
      <section className="border-b border-line bg-surface/40 py-14">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-xs font-medium uppercase tracking-widest text-muted">
                Verified Registry
              </p>
              <h2 className="mt-1 text-lg font-semibold text-fg">
                Raydium CLMM xStocks Universe
              </h2>
            </div>
            <Link
              href="/app/markets"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-muted transition-colors hover:text-fg"
            >
              Inspect live CLMM depth
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="mt-6 grid grid-cols-2 gap-2.5 sm:grid-cols-5">
            {primaryPools.map((pool) => (
              <div
                key={pool.poolAddress}
                className="flex items-center justify-between rounded-lg border border-line bg-surface px-3.5 py-2.5 shadow-card"
              >
                <div>
                  <div className="font-mono text-xs font-semibold text-fg">
                    {pool.ticker}
                  </div>
                  <div className="text-[11px] text-muted">{pool.pairLabel}</div>
                </div>
                <Layers className="h-3.5 w-3.5 text-muted" />
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 6. FAQ ACCORDION */}
      <section className="border-b border-line py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="grid gap-10 lg:grid-cols-12">
            <div className="lg:col-span-4">
              <p className="text-xs font-medium uppercase tracking-widest text-muted">
                FAQ
              </p>
              <h2 className="mt-2 text-2xl font-semibold tracking-tight text-fg">
                Common questions
              </h2>
              <p className="mt-3 text-sm text-muted">
                Straight answers on custody, gate enforcement, and live market telemetry.
              </p>
            </div>
            <div className="lg:col-span-8">
              <FaqAccordion />
            </div>
          </div>
        </div>
      </section>

      {/* 7. FULL-WIDTH INVERTED CTA BANNER */}
      <section className="py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="flex flex-col items-start justify-between gap-6 rounded-2xl bg-accent px-8 py-12 text-accent-ink shadow-card md:flex-row md:items-center md:px-12">
            <div className="max-w-xl">
              <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">
                Test a real Pine Script in 30 seconds.
              </h2>
              <p className="mt-2 text-sm opacity-80">
                Zero wallet connection. Zero API keys. Compare a naive 24/7 script against
                a session-guarded preset directly in your browser.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link
                href="/demo"
                className="inline-flex items-center gap-2 rounded-full bg-surface px-5 py-2.5 text-sm font-medium text-fg transition-opacity hover:opacity-90"
              >
                Launch Interactive Demo
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/docs"
                className="inline-flex items-center gap-2 rounded-full border border-current/25 px-5 py-2.5 text-sm font-medium transition-opacity hover:opacity-80"
              >
                Read Docs
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
