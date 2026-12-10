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
  Sparkles,
} from "lucide-react";
import { VERIFIED_XSTOCKS_POOLS } from "@temper/core";
import { FaqAccordion } from "@/components/marketing/faq-accordion";

const HERO_ORBS = [
  { ticker: "NVDAx", delta: "+0.0 bps", pos: "left-[3%] top-[14%]" },
  { ticker: "TSLAx", delta: "CLMM", pos: "left-[9%] top-[44%]" },
  { ticker: "SPYx", delta: "US Guard", pos: "right-[9%] top-[42%]" },
  { ticker: "AAPLx", delta: "Verified", pos: "right-[3%] top-[14%]" },
];

const HERO_METRICS = [
  {
    label: "Verified CLMM Pools",
    value: String(VERIFIED_XSTOCKS_POOLS.length),
    detail: "Raydium CLMM xStocks · illiquid wrappers excluded",
    badge: "Live",
    badgeClass: "bg-success-bg text-success",
  },
  {
    label: "Pre-Flight Gate",
    value: "7-Point",
    detail: "30% unseen holdout · SHA-256 bound",
    badge: "Passport",
    badgeClass: "bg-preview-bg text-preview",
  },
  {
    label: "Risk Firewall",
    value: "±75 bps",
    detail: "Basis cap · $250K pool depth floor",
    badge: "Enforced",
    badgeClass: "bg-info-bg text-info",
  },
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
    accent: "text-info bg-info-bg",
    dark: false,
  },
  {
    icon: Cpu,
    title: "Off-Thread Worker Replay",
    description:
      "Runs OpenPineScript inside a dedicated Web Worker with deterministic bar-by-bar execution, keeping the terminal responsive at 60fps.",
    accent: "text-preview bg-preview-bg",
    dark: false,
  },
  {
    icon: ShieldCheck,
    title: "7-Point Pre-Flight Gate",
    description:
      "Splits live OHLCV into 70% training and 30% unseen holdout. Any script that fails holdout drawdown, slippage, or trade count stays blocked.",
    accent: "text-success bg-success-bg",
    dark: true,
  },
  {
    icon: Activity,
    title: "Basis & CLMM Depth Guard",
    description:
      "Continuously measures on-chain pool mid-price against global reference prices and models concentrated liquidity slippage before routing.",
    accent: "text-warn bg-warn-bg",
    dark: false,
  },
  {
    icon: Lock,
    title: "Deterministic Risk Firewall",
    description:
      "Enforces mint allowlists, notional caps, daily kill-switches, and slippage limits on every Jupiter Swap V1 quote with zero custodial custody.",
    accent: "text-fg bg-surface-2",
    dark: false,
  },
  {
    icon: GitBranch,
    title: "SPL Memo v2 Audit Trail",
    description:
      "Every live order attaches a compact JSON memo binding the exact strategy SHA-256 hash, gate verdict, and basis snapshot on-chain.",
    accent: "text-preview bg-preview-bg",
    dark: false,
  },
];

export default function LandingPage() {
  const verifiedPools = VERIFIED_XSTOCKS_POOLS;

  return (
    <div className="bg-bg text-fg">
      {/* 1. HERO SECTION — Expo-inspired soft sky-blue atmospheric wash */}
      <section className="hero-sky-wash relative overflow-hidden border-b border-line pb-20 pt-14 sm:pt-20">
        {/* Subtle floating ticker badges (wide desktop) */}
        <div aria-hidden="true" className="pointer-events-none hidden xl:block">
          {HERO_ORBS.map((orb) => (
            <div
              key={orb.ticker}
              className={`absolute ${orb.pos} flex items-center gap-2 rounded-full border border-line bg-surface/90 px-3 py-1.5 text-[11px] font-mono font-medium text-fg shadow-card backdrop-blur-sm`}
            >
              <span className="h-1.5 w-1.5 rounded-full bg-success" />
              <span>{orb.ticker}</span>
              <span className="text-muted">{orb.delta}</span>
            </div>
          ))}
        </div>

        <div className="relative mx-auto max-w-5xl px-4 text-center sm:px-6">
          <div className="inline-flex items-center gap-2 rounded-full border border-line bg-surface/90 px-3.5 py-1 text-[11px] font-semibold uppercase tracking-[0.08em] text-fg shadow-card backdrop-blur-sm">
            <span className="h-1.5 w-1.5 rounded-full bg-success" />
            Solana xStocks · Pine Script Forensics &amp; Risk Terminal
          </div>

          <h1 className="mx-auto mt-6 max-w-4xl text-4xl font-semibold tracking-[-0.03em] text-fg sm:text-[60px] sm:leading-[1.05]">
            Stress-test Pine Script
            <br />
            <span className="text-muted">before Solana capital moves.</span>
          </h1>

          <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-muted sm:text-[17px]">
            Test TradingView Pine scripts against real Solana liquidity, weekend gaps,
            and live Jupiter quotes—then lock passing strategies behind an on-chain Risk Firewall.
          </p>

          {/* Expo-style compact 8px CTAs: Pure Black primary + White hairline secondary */}
          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <Link
              href="/demo"
              className="inline-flex h-10 items-center gap-2 rounded-control bg-accent px-5 text-sm font-medium text-accent-ink shadow-card transition-colors hover:bg-accent-hover"
            >
              Try Interactive Demo
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="/app"
              className="inline-flex h-10 items-center gap-2 rounded-control border border-line bg-surface px-5 text-sm font-medium text-fg shadow-card transition-colors hover:bg-surface-2"
            >
              <Terminal className="h-4 w-4" />
              Open Terminal
            </Link>
          </div>

          {/* Signature Dark IDE & Pre-Flight Gate Mockup Chrome (Expo-style hero centerpiece) */}
          <div className="mx-auto mt-12 max-w-4xl overflow-hidden rounded-[16px] border border-line bg-surface-dark text-left text-white shadow-[0_20px_50px_rgba(0,0,0,0.14)]">
            <div className="flex items-center justify-between border-b border-white/10 bg-[#121215] px-4 py-2.5">
              <div className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full bg-white/20" />
                <span className="h-2.5 w-2.5 rounded-full bg-white/20" />
                <span className="h-2.5 w-2.5 rounded-full bg-white/20" />
                <span className="ml-2 font-mono text-[11px] text-[#b0b4ba]">
                  nvda-us-session-guard.pine · NVDAx / USDC (1h)
                </span>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#16a34a]/20 px-2.5 py-0.5 font-mono text-[10px] font-semibold text-[#4ade80]">
                <span className="h-1.5 w-1.5 rounded-full bg-[#4ade80]" />
                GATE_PASS · 7/7
              </span>
            </div>

            <div className="grid divide-y divide-white/10 md:grid-cols-12 md:divide-x md:divide-y-0">
              {/* Left: Pine Code Block */}
              <div className="p-5 md:col-span-7">
                <div className="mb-2 flex items-center justify-between text-[11px] font-mono text-[#b0b4ba]">
                  <span>3-Line US Session &amp; Volume Guard</span>
                  <span className="text-[#47c2ff]">0 lint errors</span>
                </div>
                <pre className="overflow-x-auto font-mono text-[12px] leading-6 text-[#e5e7eb]">
                  <code>
                    <span className="text-[#9ca3af]">{"//@version=5\n"}</span>
                    <span className="text-[#47c2ff]">{"in_us_session"}</span>
                    {" = (dayofweek >= 2 and dayofweek <= 6)\n"}
                    {"  and (hour >= 13 and hour < 22)\n"}
                    <span className="text-[#47c2ff]">{"vol_floor"}</span>
                    {" = volume >= ta.sma(volume, 20) * 0.35\n"}
                    <span className="text-[#4ade80]">{"if"}</span>
                    {" in_us_session and vol_floor and ta.crossover(fast, slow)\n"}
                    {"    strategy.entry("}
                    <span className="text-[#fcd34d]">{'"Long"'}</span>
                    {", strategy.long)"}
                  </code>
                </pre>
              </div>

              {/* Right: Live Gate & Passport Summary */}
              <div className="flex flex-col justify-between gap-4 bg-[#1a1a1d] p-5 md:col-span-5">
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[#b0b4ba]">30% Unseen Holdout DD</span>
                    <span className="font-mono font-semibold text-[#4ade80]">0.84%</span>
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[#b0b4ba]">Weekend Loss Share</span>
                    <span className="font-mono font-semibold text-white">0.00%</span>
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[#b0b4ba]">CLMM Liquidity Floor</span>
                    <span className="font-mono font-semibold text-[#47c2ff]">$2.31M</span>
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[#b0b4ba]">Risk Firewall Status</span>
                    <span className="font-mono font-semibold text-[#4ade80]">UNLOCKED</span>
                  </div>
                </div>
                <div className="rounded-control border border-white/10 bg-[#121215] px-3 py-2 font-mono text-[10px] text-[#c084fc]">
                  SPL Memo v2 · sha256: 2be5337b…8b1
                </div>
              </div>
            </div>
          </div>

          {/* 3 Metric Cards */}
          <div className="mx-auto mt-8 grid max-w-4xl gap-3 text-left sm:grid-cols-3">
            {HERO_METRICS.map((m) => (
              <div
                key={m.label}
                className="rounded-card border border-line bg-surface p-5 shadow-card"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-muted">
                    {m.label}
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${m.badgeClass}`}
                  >
                    {m.badge}
                  </span>
                </div>
                <div className="mt-2 font-mono text-2xl font-semibold tracking-tight text-fg tabular-nums">
                  {m.value}
                </div>
                <div className="mt-1 text-xs text-muted">{m.detail}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 2. EXECUTION PIPELINE (Pure White Canvas) */}
      <section className="border-b border-line bg-bg py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="mx-auto max-w-2xl text-center">
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-link">
              Execution Pipeline
            </p>
            <h2 className="mt-2 text-2xl font-semibold tracking-[-0.025em] text-fg sm:text-4xl">
              Four deterministic gates between code and chain.
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-muted">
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
                tagClass: "bg-info-bg text-info",
              },
              {
                step: "02",
                title: "70/30 Worker Replay",
                desc: "Simulates fills off-thread on live Raydium OHLCV with explicit slippage & basis fees.",
                tag: "Unseen Holdout",
                tagClass: "bg-warn-bg text-warn",
              },
              {
                step: "03",
                title: "7-Point Gate",
                desc: "Hashes source + thresholds into a SHA-256 Strategy Passport required for execution.",
                tag: "Passport",
                tagClass: "bg-preview-bg text-preview",
              },
              {
                step: "04",
                title: "Risk Firewall + Memo",
                desc: "Verifies ±75 bps basis cap & $250K depth floor, then routes Jupiter Swap V1 + SPL Memo v2.",
                tag: "Non-Custodial",
                tagClass: "bg-success-bg text-success",
              },
            ].map((stage) => (
              <div
                key={stage.step}
                className="flex flex-col justify-between rounded-card border border-line bg-surface p-5 shadow-card"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-semibold text-muted">
                      STAGE {stage.step}
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${stage.tagClass}`}
                    >
                      {stage.tag}
                    </span>
                  </div>
                  <h3 className="mt-4 text-base font-semibold text-fg">{stage.title}</h3>
                  <p className="mt-2 text-xs leading-relaxed text-muted">{stage.desc}</p>
                </div>
                <div className="mt-5 flex items-center gap-1.5 text-[11px] font-medium text-muted">
                  <CheckCircle2 className="h-3.5 w-3.5 text-success" />
                  Enforced in code
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 3. 5-METRIC CENTERED STRIP (Soft Alternating Band #fafafa) */}
      <section className="border-b border-line bg-bg-soft py-14">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="grid grid-cols-2 gap-6 text-center sm:grid-cols-3 lg:grid-cols-5">
            {STRIP_METRICS.map((item) => (
              <div key={item.label} className="space-y-1">
                <div className="font-mono text-2xl font-semibold tracking-tight text-fg tabular-nums sm:text-3xl">
                  {item.value}
                </div>
                <div className="text-xs text-muted">{item.label}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 4. WHY TEMPER (2-COL INTRO + 2x3 BENTO GRID WITH INVERTED DARK FEATURE CARD) */}
      <section className="border-b border-line bg-bg py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="grid gap-10 lg:grid-cols-12">
            <div className="lg:col-span-4">
              <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-link">
                Why Temper
              </p>
              <h2 className="mt-2 text-2xl font-semibold tracking-[-0.025em] text-fg sm:text-3xl">
                Built for the realities of 24/7 tokenized equities.
              </h2>
              <p className="mt-4 text-sm leading-relaxed text-muted">
                Standard TradingView backtests assume infinite liquidity, zero basis spread,
                and continuous equity markets. Temper surfaces weekend CLMM drag and blocks
                overfit scripts before they touch mainnet.
              </p>
              {/* Expo inline blue link (#0d74ce) — never a blue button */}
              <Link
                href="/for-traders"
                className="mt-6 inline-flex items-center gap-1.5 text-sm font-medium text-link underline-offset-4 hover:underline"
              >
                Read the trader breakdown
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:col-span-8">
              {BENTO_FEATURES.map((feat) => {
                const Icon = feat.icon;
                if (feat.dark) {
                  return (
                    <div
                      key={feat.title}
                      className="rounded-card border border-line bg-surface-dark p-6 text-white shadow-card"
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex h-9 w-9 items-center justify-center rounded-control bg-[#16a34a]/20 text-[#4ade80]">
                          <Icon className="h-4 w-4" />
                        </div>
                        <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-0.5 text-[10px] font-semibold text-white">
                          <Sparkles className="h-3 w-3 text-[#47c2ff]" />
                          Core Guard
                        </span>
                      </div>
                      <h3 className="mt-4 text-sm font-semibold text-white">
                        {feat.title}
                      </h3>
                      <p className="mt-1.5 text-xs leading-relaxed text-[#b0b4ba]">
                        {feat.description}
                      </p>
                    </div>
                  );
                }
                return (
                  <div
                    key={feat.title}
                    className="rounded-card border border-line bg-surface p-6 shadow-card"
                  >
                    <div
                      className={`flex h-9 w-9 items-center justify-center rounded-control ${feat.accent}`}
                    >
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
      <section className="border-b border-line bg-bg-soft py-14">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">
                Verified Registry
              </p>
              <h2 className="mt-1 text-lg font-semibold text-fg">
                Raydium CLMM xStocks Universe
              </h2>
            </div>
            <Link
              href="/app/markets"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-link underline-offset-4 hover:underline"
            >
              Inspect live CLMM depth
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="mt-6 grid grid-cols-2 gap-2.5 sm:grid-cols-5">
            {verifiedPools.map((pool) => (
              <div
                key={pool.poolAddress}
                className="flex items-center justify-between rounded-control border border-line bg-surface px-3.5 py-2.5 shadow-card"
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
      <section className="border-b border-line bg-bg py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="grid gap-10 lg:grid-cols-12">
            <div className="lg:col-span-4">
              <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-link">
                FAQ
              </p>
              <h2 className="mt-2 text-2xl font-semibold tracking-[-0.025em] text-fg">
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

      {/* 7. FULL-WIDTH DARK SURFACE CTA BANNER */}
      <section className="bg-bg py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="flex flex-col items-start justify-between gap-6 rounded-[16px] border border-line bg-surface-dark px-8 py-12 text-white shadow-card md:flex-row md:items-center md:px-12">
            <div className="max-w-xl">
              <h2 className="text-2xl font-semibold tracking-[-0.025em] sm:text-3xl">
                Test a real Pine Script in 30 seconds.
              </h2>
              <p className="mt-2 text-sm text-[#b0b4ba]">
                Zero wallet connection. Zero API keys. Compare a naive 24/7 script against
                a session-guarded preset directly in your browser.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link
                href="/demo"
                className="inline-flex h-10 items-center gap-2 rounded-control bg-white px-5 text-sm font-medium text-[#171717] transition-opacity hover:opacity-90"
              >
                Launch Interactive Demo
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/docs"
                className="inline-flex h-10 items-center gap-2 rounded-control border border-white/20 px-5 text-sm font-medium text-white transition-colors hover:bg-white/10"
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
