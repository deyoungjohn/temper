import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  Activity,
  BadgeCheck,
  CheckCircle2,
  ExternalLink,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import { getPassportById } from "@temper/core";
import {
  formatCriterionLimit,
  formatCriterionValue,
  formatFirewallReason,
  formatGateStatus,
} from "@/lib/ui-labels";
import { MarketingNavbar } from "@/components/marketing/navbar";
import { MarketingFooter } from "@/components/marketing/footer";
import { PassportAnchorActions } from "@/components/PassportAnchorActions";
import { CopyableHash } from "@/components/ui/copyable-hash";

export const dynamic = "force-dynamic";

const HONESTY_ROWS = [
  {
    property: "Zero Lookahead / Repainting Static Check",
    type: "Enforced by Code",
    detail: "Static linter blocks Gate Pass approval on any error diagnostic.",
  },
  {
    property: "70% Dev / 30% Unseen Holdout Partition",
    type: "Enforced by Code",
    detail: "Deterministic slice with immutable gate thresholds SHA-256 fingerprint.",
  },
  {
    property: "±75 bps Basis Cap & $250K Liquidity Floor",
    type: "Enforced by Code",
    detail: "Stateless Risk Firewall rejects orders & Blinks violating bounds.",
  },
  {
    property: "Non-Custodial Anchor Risk Firewall",
    type: "Enforced by Code",
    detail: "Enforces user-owned Policy PDA spend & basis caps before Jupiter Swap V1 + SPL Memo v2.",
  },
  {
    property: "Historical Holdout Return & Drawdown",
    type: "Measured (Historical)",
    detail: "Observed on past Raydium OHLCV; future regimes may diverge.",
  },
  {
    property: "3-Way Shadow Reality Check (bps Diff)",
    type: "Measured (Point-in-Time)",
    detail: "Tracks Pine Bar-Close vs. Simulated CLMM vs. Jupiter Quote.",
  },
];

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const passport = await getPassportById(id);
  if (!passport) {
    return { title: "Strategy Passport" };
  }
  return {
    title: `${passport.name} (${passport.ticker})`,
    description: `Verified SHA-256 Strategy Passport for ${passport.name} on ${passport.ticker} with 7-Point Preflight Gate proof and Solana SPL Memo v2 anchoring.`,
  };
}

export default async function PublicPassportPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const passport = getPassportById(id);
  if (!passport) {
    notFound();
  }

  return (
    <div className="flex min-h-dvh flex-col bg-bg text-fg">
      <MarketingNavbar />

      <main className="mx-auto w-full max-w-5xl flex-1 space-y-6 px-4 py-10 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/app/passports"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-muted hover:text-fg"
          >
            Back to Strategy Passports
          </Link>
          <a
            href="https://www.coingecko.com/en/api"
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-full border border-line bg-surface px-3 py-1 text-[11px] font-medium text-muted transition-colors hover:text-fg"
          >
            Powered by CoinGecko API
          </a>
        </div>

        {/* Header Banner */}
        <section className="rounded-card border border-line bg-surface p-6 shadow-card">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-preview-bg px-2.5 py-0.5 text-[11px] font-semibold text-preview">
                  <BadgeCheck className="size-3.5" />
                  STRATEGY PASSPORT
                </span>
                {passport.seeded ? (
                  <span className="rounded-full border border-warn/40 bg-warn-bg px-2.5 py-0.5 text-[11px] font-semibold text-warn">
                    Sample Reference
                  </span>
                ) : null}
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                    passport.gateStatus === "PASS"
                      ? "bg-success-bg text-success"
                      : "bg-danger-bg text-danger"
                  }`}
                >
                  {formatGateStatus(passport.gateStatus)}
                </span>
                <span className="text-xs text-muted">
                  {passport.ticker} · {passport.timeframe}
                </span>
              </div>
              <h1 className="mt-3 text-2xl font-semibold tracking-tight text-fg sm:text-3xl">
                {passport.name}
              </h1>
              <div className="mt-1.5 flex items-center gap-1.5 text-xs text-muted">
                <span>Pool:</span>
                <CopyableHash
                  value={passport.poolAddress}
                  head={3}
                  tail={3}
                  href={`https://solscan.io/account/${passport.poolAddress}`}
                  label="Copy full pool address"
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <Link
                href={`/api/actions/mirror/${passport.id}`}
                target="_blank"
                className="inline-flex h-9 items-center gap-1.5 rounded-control bg-accent px-4 text-xs font-medium text-accent-ink hover:bg-accent-hover"
              >
                Solana Blink Action JSON
                <ExternalLink className="size-3.5" />
              </Link>
              <Link
                href="/app"
                className="inline-flex h-9 items-center gap-1.5 rounded-control border border-line bg-surface-2 px-4 text-xs font-medium text-fg hover:bg-bg-soft"
              >
                Open in Terminal
              </Link>
            </div>
          </div>

          {passport.seeded ? (
            <div className="mt-4 rounded-control border border-warn/35 bg-warn-bg/50 px-3.5 py-2.5 text-xs text-fg">
              <span className="font-semibold text-warn">Sample Reference Passport:</span>{" "}
              Pre-seeded from deterministic fixture data so visitors can inspect a complete passport. Mint your own live Strategy Passport from the Pine Terminal after passing the 7-Point Preflight Gate.
            </div>
          ) : null}

          {/* Shortened, 1-Click Copyable Cryptographic Hashes */}
          <div className="mt-5 grid gap-3 sm:grid-cols-3">
            <div className="rounded-control border border-line bg-bg-soft p-3">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-muted">
                .pine Source SHA-256
              </div>
              <div className="mt-1.5 text-xs">
                <CopyableHash
                  value={passport.scriptSha256}
                  head={4}
                  tail={4}
                  label="Copy full .pine source SHA-256"
                />
              </div>
            </div>
            <div className="rounded-control border border-line bg-bg-soft p-3">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-muted">
                Candle Window Hash
              </div>
              <div className="mt-1.5 text-xs">
                <CopyableHash
                  value={passport.candleWindowHash}
                  head={4}
                  tail={4}
                  label="Copy full candle window hash"
                />
              </div>
            </div>
            <div className="rounded-control border border-line bg-bg-soft p-3">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-muted">
                Thresholds Fingerprint
              </div>
              <div className="mt-1.5 text-xs">
                <CopyableHash
                  value={passport.thresholdsFingerprint}
                  head={4}
                  tail={4}
                  label="Copy full thresholds fingerprint"
                />
              </div>
            </div>
          </div>

          <PassportAnchorActions
            passportId={passport.id}
            initialSignature={passport.solscanMemoTxSignature}
          />
        </section>

        {/* 7-Point Holdout Gate Scorecard + 3-Way Shadow Reality Check */}
        <div className="grid gap-5 lg:grid-cols-12">
          <section className="rounded-card border border-line bg-surface p-5 shadow-card lg:col-span-7">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="inline-flex items-center gap-2 text-sm font-semibold text-fg">
                <ShieldCheck className="size-4 text-success" />
                7-Point Unseen Holdout Scorecard
              </h2>
              <span className="text-[11px] font-caption text-muted">
                {passport.holdoutSummary.barCount} unseen bars
              </span>
            </div>
            <div className="divide-y divide-line">
              {passport.criteria.map((c) => (
                <div
                  key={c.id}
                  className="flex items-center justify-between gap-3 py-2.5 text-xs"
                >
                  <div className="flex items-center gap-2">
                    {c.passed ? (
                      <CheckCircle2 className="size-3.5 shrink-0 text-success" />
                    ) : (
                      <XCircle className="size-3.5 shrink-0 text-danger" />
                    )}
                    <span className="text-fg">{c.label}</span>
                  </div>
                  <div className="tabular-nums">
                    <span className={c.passed ? "font-medium text-success" : "font-medium text-danger"}>
                      {formatCriterionValue(c.actual, c.unit)}
                    </span>
                    <span className="ml-2 text-[11px] font-caption text-muted">
                      ({formatCriterionLimit(c.operator, c.threshold, c.unit)})
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="flex flex-col justify-between gap-4 rounded-card border border-line bg-surface p-5 shadow-card lg:col-span-5">
            <div>
              <h2 className="inline-flex items-center gap-2 text-sm font-semibold text-fg">
                <Activity className="size-4 text-info" />
                3-Way Shadow Reality Check
              </h2>
              <p className="mt-1 text-xs font-caption text-muted">
                Latest calibration snapshot comparing Pine bar-close, simulated CLMM fill,
                and Jupiter quote.
              </p>

              <div className="mt-4 space-y-2.5 text-xs">
                <div className="flex justify-between rounded-control border border-line bg-bg-soft px-3 py-2">
                  <span className="text-muted">Pine Bar-Close</span>
                  <span className="font-semibold tabular-nums text-fg">
                    ${passport.latestShadow.pineBarClosePx.toFixed(2)}
                  </span>
                </div>
                <div className="flex justify-between rounded-control border border-line bg-bg-soft px-3 py-2">
                  <span className="text-muted">Simulated CLMM Fill</span>
                  <span className="font-semibold tabular-nums text-info">
                    ${passport.latestShadow.simulatedClmmFillPx.toFixed(2)} (
                    {passport.latestShadow.simVsSignalBps.toFixed(2)} bps)
                  </span>
                </div>
                <div className="flex justify-between rounded-control border border-line bg-bg-soft px-3 py-2">
                  <span className="text-muted">Actual Jupiter Fill</span>
                  <span className="font-semibold tabular-nums text-success">
                    ${passport.latestShadow.actualJupiterFillPx.toFixed(2)} (
                    {passport.latestShadow.jupVsSignalBps.toFixed(2)} bps)
                  </span>
                </div>
                <div className="flex justify-between rounded-control border border-line bg-bg-soft px-3 py-2">
                  <span className="text-muted">Avg Price Diff (Live − Sim)</span>
                  <span className="font-semibold tabular-nums text-fg">
                    {passport.latestShadow.avgPriceDiffBps >= 0 ? "+" : ""}
                    {passport.latestShadow.avgPriceDiffBps.toFixed(2)} bps
                  </span>
                </div>
              </div>
            </div>

            {passport.latestShadow.hints[0] && (
              <div className="rounded-control border border-success/30 bg-success-bg/50 p-3 text-xs">
                <div className="text-[11px] font-semibold text-success">
                  {formatFirewallReason(passport.latestShadow.hints[0].code)}
                </div>
                <p className="mt-0.5 text-fg">
                  {passport.latestShadow.hints[0].message}
                </p>
              </div>
            )}
          </section>
        </div>

        {/* Enforced-by-Code vs. Measured Honesty Table */}
        <section className="rounded-card border border-line bg-surface p-5 shadow-card">
          <h2 className="text-sm font-semibold text-fg">
            Enforced-by-Code vs. Measured Honesty Table
          </h2>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-line text-[11px] uppercase text-muted">
                <tr>
                  <th className="py-2.5 pr-4">Property</th>
                  <th className="px-4 py-2.5">Classification</th>
                  <th className="py-2.5 pl-4">Verification Mechanism</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {HONESTY_ROWS.map((row) => (
                  <tr key={row.property}>
                    <td className="py-2.5 pr-4 font-medium text-fg">{row.property}</td>
                    <td className="px-4 py-2.5">
                      <span className="rounded-full border border-line bg-surface-2 px-2 py-0.5 text-[10px] font-medium text-fg">
                        {row.type}
                      </span>
                    </td>
                    <td className="py-2.5 pl-4 text-muted">{row.detail}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </main>

      <MarketingFooter />
    </div>
  );
}
