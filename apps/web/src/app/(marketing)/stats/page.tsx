import type { Metadata } from "next";
import Link from "next/link";
import {
  Activity,
  CheckCircle2,
  ExternalLink,
  FileJson,
  ShieldCheck,
  Wallet,
} from "lucide-react";
import { StatsTablesTabs } from "@/components/marketing/stats-tables-tabs";
import { getTemperOnchainProof } from "@/lib/onchain-proof";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Live Stats: Temper transactions on Solana Mainnet",
  description:
    "Live, verifiable Solana Mainnet onchain proof of every PolicyAccount PDA and guarded equity swap executed through Temper's Anchor Risk Firewall (CepDtkCzjkvJxqYqU4djbYaUG3auV8gdwjAWeZWSuwL4).",
};

function shortAddr(addr: string, head = 6, tail = 6): string {
  if (addr.length <= head + tail + 3) return addr;
  return `${addr.slice(0, head)}…${addr.slice(-tail)}`;
}

function formatUtc(iso: string | null): string {
  if (!iso) return "Confirmed";
  const d = new Date(iso);
  return d.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "UTC",
    timeZoneName: "short",
  });
}

export default async function ProofPage() {
  const proof = await getTemperOnchainProof();

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Dataset",
    name: "Temper Solana Mainnet Onchain Execution Proof",
    description:
      "Live verifiable ledger of PolicyAccount PDAs and guarded Jupiter CPI tokenized equity swaps executed through Temper's Anchor Risk Firewall on Solana Mainnet.",
    url: proof.endpoints.statsPage,
    distribution: [
      {
        "@type": "DataDownload",
        encodingFormat: "application/json",
        contentUrl: proof.endpoints.statsJson,
      },
    ],
    identifier: proof.programId,
    dateModified: proof.fetchedAtIso,
  };

  return (
    <div className="bg-bg text-fg">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      {/* Hero Section */}
      <section className="border-b border-line py-12 sm:py-16">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-success/35 bg-success-bg px-3 py-1 text-[11px] font-semibold text-success">
              <span className="size-1.5 rounded-full bg-success" />
              Live Solana Mainnet Proof
            </span>
            <span className="rounded-full border border-line bg-surface px-3 py-1 text-[11px] font-medium text-muted">
              0% Protocol Fees
            </span>
            <span className="rounded-full border border-line bg-surface px-3 py-1 text-[11px] font-medium text-muted">
              Updated {formatUtc(proof.fetchedAtIso)}
            </span>
          </div>

          <h1 className="mt-4 text-3xl font-semibold tracking-[-0.03em] text-fg sm:text-5xl">
            Every Trade, Onchain
          </h1>

          <p className="mt-4 max-w-3xl text-sm leading-relaxed text-muted sm:text-[15px]">
            Every Policy PDA and guarded tokenized-equity swap below is queried live from Solana
            Mainnet through Temper&apos;s deployed Anchor Risk Firewall program,{" "}
            <a
              href={proof.programSolscanUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-accent-text underline decoration-line underline-offset-2 hover:text-fg tabular-nums"
            >
              {proof.programId}
            </a>
            . Each row links directly to Solscan so anyone can independently verify the onchain
            state. The same live dataset is available at{" "}
            <Link
              href="/stats.json"
              className="font-semibold text-fg underline decoration-line underline-offset-2 hover:text-accent-text"
            >
              /stats.json
            </Link>{" "}
            and{" "}
            <Link
              href="/api/stats"
              className="font-semibold text-fg underline decoration-line underline-offset-2 hover:text-accent-text"
            >
              /api/stats
            </Link>{" "}
            for scripts and AI agents.
          </p>

          {/* 4 Live KPI Cards */}
          <div className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-card border border-line bg-surface p-5 shadow-card">
              <div className="flex items-center justify-between text-xs font-medium text-muted">
                <span>Confirmed Transactions</span>
                <Activity className="size-4 text-accent-text" />
              </div>
              <p className="mt-2 text-3xl font-semibold tracking-tight text-fg tabular-nums">
                {proof.summary.confirmedTransactions}
              </p>
              <p className="mt-1 text-xs text-muted">100% finalized on Solana Mainnet</p>
            </div>

            <div className="rounded-card border border-line bg-surface p-5 shadow-card">
              <div className="flex items-center justify-between text-xs font-medium text-muted">
                <span>Guarded Swaps Executed</span>
                <CheckCircle2 className="size-4 text-success" />
              </div>
              <p className="mt-2 text-3xl font-semibold tracking-tight text-fg tabular-nums">
                {proof.summary.guardedSwapsExecuted}
              </p>
              <p className="mt-1 text-xs text-muted">Recorded inside onchain Policy PDAs</p>
            </div>

            <div className="rounded-card border border-line bg-surface p-5 shadow-card">
              <div className="flex items-center justify-between text-xs font-medium text-muted">
                <span>Policy PDAs Deployed</span>
                <ShieldCheck className="size-4 text-accent-text" />
              </div>
              <p className="mt-2 text-3xl font-semibold tracking-tight text-fg tabular-nums">
                {proof.summary.policyPdasDeployed}
              </p>
              <p className="mt-1 text-xs text-muted">
                {proof.summary.activePolicyPdas} active · {proof.summary.revokedPolicyPdas} revoked
              </p>
            </div>

            <div className="rounded-card border border-line bg-surface p-5 shadow-card">
              <div className="flex items-center justify-between text-xs font-medium text-muted">
                <span>Independent Wallets</span>
                <Wallet className="size-4 text-muted" />
              </div>
              <p className="mt-2 text-3xl font-semibold tracking-tight text-fg tabular-nums">
                {proof.summary.uniqueTraderWallets}
              </p>
              <p className="mt-1 text-xs text-muted">Non-custodial PDA delegation</p>
            </div>
          </div>

          {/* Anchor Program Metadata Strip */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-card border border-line bg-surface-2/70 px-5 py-3.5 text-xs">
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
              <div>
                <span className="text-muted">Anchor Program: </span>
                <a
                  href={proof.programSolscanUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-semibold text-accent-text hover:underline tabular-nums"
                >
                  {proof.programId}
                  <ExternalLink className="size-3" />
                </a>
              </div>
              <div>
                <span className="text-muted">ProgramData: </span>
                <a
                  href={`https://solscan.io/account/${proof.programDataAddress}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-medium text-fg hover:text-accent-text tabular-nums"
                >
                  {shortAddr(proof.programDataAddress, 8, 6)}
                  <ExternalLink className="size-3" />
                </a>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Link
                href="/stats.json"
                className="inline-flex items-center gap-1.5 rounded-[8px] border border-line bg-surface px-3 py-1.5 text-xs font-medium text-fg transition-colors hover:bg-bg-soft"
              >
                <FileJson className="size-3.5 text-accent-text" />
                /stats.json
              </Link>
              <Link
                href="/docs/anchor-firewall"
                className="inline-flex items-center gap-1.5 rounded-[8px] border border-line bg-surface px-3 py-1.5 text-xs font-medium text-muted transition-colors hover:text-fg"
              >
                Anchor Spec
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Paginated Tabs Section */}
      <section className="py-12">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <StatsTablesTabs
            pdas={proof.pdas}
            transactions={proof.transactions}
            programId={proof.programId}
          />
        </div>
      </section>
    </div>
  );
}
