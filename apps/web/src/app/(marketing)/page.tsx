import Link from "next/link";
import {
  ShieldCheck,
  FileCode2,
  Activity,
  GitBranch,
  Lock,
  Terminal,
  Cpu,
  CheckCircle2,
} from "lucide-react";
import { ALLOWLISTED_ALL_MINTS, CURATED_EQUITY_POOLS } from "@temper/core";
import { ClosingCtaCard } from "@/components/marketing/closing-cta-card";
import {
  EquityRegistryMarquee,
  type MarqueeEquityItem,
} from "@/components/marketing/equity-registry-marquee";
import { FaqAccordion } from "@/components/marketing/faq-accordion";
import { ScrollEditorialStatement } from "@/components/marketing/scroll-editorial-statement";
import { ScrollReveal } from "@/components/marketing/scroll-reveal";
import { BentoCapabilities } from "@/components/marketing/bento-capabilities";
import { HeroOverviewMock } from "@/components/marketing/hero-overview-mock";
import { LiveOnchainStats } from "@/components/marketing/live-onchain-stats";
import { TemperFlowDiagram } from "@/components/marketing/temper-flow-diagram";
import { TrustShowcase } from "@/components/marketing/trust-showcase";

const HERO_METRICS = [
  {
    label: "Curated equity pools",
    value: String(CURATED_EQUITY_POOLS.length),
    detail: "xStocks, Backpack & PreStocks · illiquid wrappers excluded",
    meta: "Live",
  },
  {
    label: "Preflight gate",
    value: "7-Point",
    detail: "30% unseen holdout · SHA-256 bound",
    meta: "Passport",
  },
  {
    label: "Risk firewall",
    value: "±75 bps",
    detail: "Basis cap · $250K pool depth floor",
    meta: "Enforced",
  },
];

const STRIP_METRICS = [
  { value: "7", label: "Static linter rules" },
  { value: "30%", label: "Unseen holdout split" },
  { value: "±75 bps", label: "Max basis tolerance" },
  { value: "$250K", label: "CLMM depth floor" },
  { value: "41", label: "Verified equity pools" },
];

const BENTO_FEATURES = [
  {
    icon: FileCode2,
    title: "Static Pine Forensics",
    description:
      "Detects lookahead bias, non-standard repainting charts, future bar references, and missing session guards before a single trade is simulated.",
    featured: false,
  },
  {
    icon: Cpu,
    title: "Off-Thread Worker Replay",
    description:
      "Runs OpenPineScript inside a dedicated Web Worker with deterministic bar-by-bar execution, keeping the terminal responsive at 60fps.",
    featured: false,
  },
  {
    icon: ShieldCheck,
    title: "7-Point Preflight Gate",
    description:
      "Splits live OHLCV into 70% training and 30% unseen holdout. Any script that fails holdout drawdown, slippage, or trade count stays blocked.",
    featured: true,
  },
  {
    icon: Activity,
    title: "Basis & CLMM Depth Guard",
    description:
      "Continuously measures on-chain pool mid-price against global reference prices and models concentrated liquidity slippage before routing.",
    featured: false,
  },
  {
    icon: Lock,
    title: "Deterministic Risk Firewall",
    description:
      "Enforces mint allowlists, notional caps, daily kill-switches, and slippage limits on every Jupiter Swap V1 quote with zero custodial custody.",
    featured: false,
  },
  {
    icon: GitBranch,
    title: "SPL Memo v2 Audit Trail",
    description:
      "Every live order attaches a compact JSON memo binding the exact strategy SHA-256 hash, gate verdict, and basis snapshot on-chain.",
    featured: false,
  },
];

const CTA_SOURCE_TICKERS = [
  "NVDAx",
  "TSLAx",
  "AAPLx",
  "SPYx",
  "QQQx",
  "METAx",
  "AMZNx",
  "COINx",
] as const;

export default function LandingPage() {
  const marqueeItems: MarqueeEquityItem[] = CURATED_EQUITY_POOLS.map((pool) => ({
    ticker: pool.ticker,
    pairLabel: pool.pairLabel,
    poolAddress: pool.poolAddress,
    issuer: pool.issuer ?? "xStocks",
    mint: ALLOWLISTED_ALL_MINTS[pool.ticker],
  }));

  const ctaSourceTokens = CTA_SOURCE_TICKERS.flatMap((ticker) => {
    const mint = ALLOWLISTED_ALL_MINTS[ticker];
    return mint ? [{ ticker, mint }] : [];
  });

  const ctaSettlementTokens = (["USDC", "SOL"] as const).flatMap((ticker) => {
    const mint = ALLOWLISTED_ALL_MINTS[ticker];
    return mint ? [{ ticker, mint }] : [];
  });

  return (
    <div className="bg-bg text-fg">
      {/* 1. HERO SECTION */}
      <section className="relative border-b border-line bg-bg pb-20 pt-16 sm:pt-24">
        <div className="relative mx-auto max-w-5xl px-4 text-center sm:px-6">
          <ScrollReveal y={16}>
            <p className="inline-flex items-center gap-2 text-xs font-medium text-muted">
              <span className="h-1.5 w-1.5 rounded-full bg-success" aria-hidden="true" />
              Solana DEX &amp; xStocks · Pine Script forensics and risk terminal
            </p>

            <h1 className="mx-auto mt-5 max-w-4xl text-4xl font-medium tracking-[-0.03em] text-fg sm:text-[60px] sm:leading-[1.04]">
              Stress-test Pine Script
              <br />
              <span className="text-accent">before Solana capital moves</span>
            </h1>

            <p className="mx-auto mt-5 max-w-xl text-base leading-relaxed text-muted sm:text-[17px]">
              Test TradingView Pine scripts against real Solana liquidity, weekend gaps,
              and live Jupiter quotes—then lock passing strategies behind an on-chain Risk Firewall.
            </p>

            <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
              <Link
                href="/demo"
                className="inline-flex h-11 items-center gap-2 rounded-control bg-accent px-5 text-sm font-medium text-accent-ink transition-colors hover:bg-accent-hover"
              >
                Try Interactive Demo
              </Link>
              <Link
                href="/app"
                className="inline-flex h-11 items-center gap-2 rounded-control border border-line bg-surface px-5 text-sm font-medium text-fg transition-colors hover:bg-surface-2"
              >
                <Terminal className="h-4 w-4 text-muted" aria-hidden="true" />
                Open Terminal
              </Link>
            </div>
          </ScrollReveal>

          {/* Theme-Aware Overview Workspace Preview */}
          <ScrollReveal delay={0.08} y={24}>
            <HeroOverviewMock />
          </ScrollReveal>

          {/* 3 Metric Cards */}
          <ScrollReveal delay={0.14} y={20}>
            <div className="mx-auto mt-8 grid max-w-4xl gap-4 text-left sm:grid-cols-3">
              {HERO_METRICS.map((m) => (
                <div
                  key={m.label}
                  className="rounded-card border border-line bg-surface p-5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-muted">
                      {m.label}
                    </span>
                    <span className="text-xs text-muted-soft">{m.meta}</span>
                  </div>
                  <div className="mt-2 text-2xl font-medium tracking-tight text-fg tabular-nums">
                    {m.value}
                  </div>
                  <div className="mt-1 text-xs text-muted">{m.detail}</div>
                </div>
              ))}
            </div>
          </ScrollReveal>
        </div>
      </section>

      {/* NEW SECTION 1: SCROLL-DRIVEN WORD-BY-WORD EDITORIAL STATEMENT */}
      <ScrollEditorialStatement />

      {/* LIVE SOLANA MAINNET ONCHAIN STATS */}
      <LiveOnchainStats />

      {/* 2. ANIMATED FLOW DIAGRAM (HASHI-STYLE) */}
      <TemperFlowDiagram />

      {/* 3. CURATED SOLANA TOKENIZED EQUITIES MARQUEE (MOVED UP TO REPLACE 5-METRIC STRIP) */}
      <section className="border-b border-line bg-bg-soft py-16">
        <ScrollReveal>
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="text-xs font-medium text-muted">
                  Verified registry
                </p>
                <h2 className="mt-1 text-lg font-medium text-fg">
                  Curated Solana Tokenized Equities
                </h2>
              </div>
              <Link
                href="/app/markets"
                className="inline-flex min-h-6 items-center gap-1.5 text-xs font-medium text-link underline-offset-4 hover:underline"
              >
                Inspect live CLMM depth
              </Link>
            </div>

            <EquityRegistryMarquee items={marqueeItems} />
          </div>
        </ScrollReveal>
      </section>

      {/* NEW SECTION 2: SAFE BY DESIGN INTERACTIVE ACCORDION + TILTED STAGE */}
      <ScrollReveal>
        <TrustShowcase />

      {/* WHAT YOU GET WITH TEMPER — SCROLL-SCALED BENTO CARDS */}
      <BentoCapabilities />
      </ScrollReveal>

      {/* 4. WHY TEMPER */}
      <section className="border-b border-line bg-bg py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="grid gap-10 lg:grid-cols-12">
            <ScrollReveal className="lg:col-span-4">
              <p className="text-xs font-medium text-accent-text">
                Why Temper
              </p>
              <h2 className="mt-2 text-2xl font-medium tracking-[-0.025em] text-fg sm:text-3xl">
                Built for the realities of 24/7 tokenized equities
              </h2>
              <p className="mt-4 text-sm leading-relaxed text-muted">
                Standard TradingView backtests assume infinite liquidity, zero basis spread,
                and continuous equity markets. Temper surfaces weekend CLMM drag and blocks
                overfit scripts before they touch mainnet.
              </p>
              <Link
                href="/for-traders"
                className="mt-6 inline-flex min-h-6 items-center gap-1.5 text-sm font-medium text-link underline-offset-4 hover:underline"
              >
                Read the trader breakdown
              </Link>
            </ScrollReveal>

            <ScrollReveal delay={0.08} className="lg:col-span-8">
              <div className="grid gap-4 sm:grid-cols-2">
                {BENTO_FEATURES.map((feat) => {
                  const Icon = feat.icon;
                  return (
                    <div
                      key={feat.title}
                      className="rounded-card border border-line bg-surface-2 p-6"
                    >
                      <div className="flex items-center justify-between">
                        <Icon className="h-4 w-4 text-muted" aria-hidden="true" />
                        {feat.featured ? (
                          <span className="text-xs font-medium text-muted">Core guard</span>
                        ) : null}
                      </div>
                      <h3 className="mt-4 text-sm font-medium text-fg">{feat.title}</h3>
                      <p className="mt-1.5 text-xs leading-relaxed text-muted">
                        {feat.description}
                      </p>
                    </div>
                  );
                })}
              </div>
            </ScrollReveal>
          </div>
        </div>
      </section>

      {/* 6. FAQ ACCORDION */}
      <section className="border-b border-line bg-bg py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="grid gap-10 lg:grid-cols-12">
            <ScrollReveal className="lg:col-span-4">
              <p className="text-xs font-medium text-accent-text">
                FAQ
              </p>
              <h2 className="mt-2 text-2xl font-medium tracking-[-0.025em] text-fg">
                Common questions
              </h2>
              <p className="mt-3 text-sm text-muted">
                Straight answers on custody, gate enforcement, and live market telemetry.
              </p>
            </ScrollReveal>
            <ScrollReveal delay={0.08} className="lg:col-span-8">
              <FaqAccordion />
            </ScrollReveal>
          </div>
        </div>
      </section>

      {/* NEW SECTION 3: ATMOSPHERIC CLOSING CTA CARD */}
      <ScrollReveal>
        <ClosingCtaCard
          sourceTokens={ctaSourceTokens}
          settlementTokens={ctaSettlementTokens}
        />
      </ScrollReveal>
    </div>
  );
}
