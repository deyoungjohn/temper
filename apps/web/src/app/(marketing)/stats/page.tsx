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

      {/* Tables Section */}
      <section className="py-12">
        <div className="mx-auto max-w-6xl space-y-12 px-4 sm:px-6">
          {/* Deployed PolicyAccount PDAs */}
          <div>
            <div className="flex flex-wrap items-end justify-between gap-2">
              <div>
                <h2 className="text-xl font-semibold tracking-[-0.02em] text-fg">
                  Deployed PolicyAccount PDAs ({proof.pdas.length})
                </h2>
                <p className="mt-1 text-xs text-muted">
                  Decoded live from Solana Mainnet onchain account data via getProgramAccounts.
                </p>
              </div>
            </div>

            <div className="mt-4 overflow-x-auto rounded-card border border-line bg-surface shadow-card">
              <table className="w-full min-w-[760px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-line bg-bg-soft/70 text-[11px] font-semibold uppercase tracking-[0.04em] text-muted">
                    <th scope="col" className="px-4 py-3">#</th>
                    <th scope="col" className="px-4 py-3">Policy PDA</th>
                    <th scope="col" className="px-4 py-3">Owner Wallet</th>
                    <th scope="col" className="px-4 py-3">Order / 24h Cap</th>
                    <th scope="col" className="px-4 py-3">Basis Cap</th>
                    <th scope="col" className="px-4 py-3">Executions</th>
                    <th scope="col" className="px-4 py-3">Status</th>
                    <th scope="col" className="px-4 py-3 text-right">Explorer</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {proof.pdas.map((pda, idx) => (
                    <tr key={pda.pda} className="transition-colors hover:bg-surface-2/60">
                      <td className="px-4 py-3 text-muted tabular-nums">{idx + 1}</td>
                      <td className="px-4 py-3 font-medium text-fg tabular-nums">
                        {shortAddr(pda.pda, 8, 6)}
                      </td>
                      <td className="px-4 py-3 text-muted tabular-nums">
                        {shortAddr(pda.owner, 6, 4)}
                      </td>
                      <td className="px-4 py-3 text-fg tabular-nums">
                        ${pda.maxOrderUsd.toFixed(2)} / ${pda.dailySpendCapUsd.toFixed(2)}
                      </td>
                      <td className="px-4 py-3 text-muted tabular-nums">
                        ±{pda.maxBasisBps} bps
                      </td>
                      <td className="px-4 py-3 font-semibold text-fg tabular-nums">
                        {pda.totalExecutions}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={
                            pda.paused
                              ? "inline-flex items-center rounded-full bg-warn-bg px-2.5 py-0.5 text-[11px] font-semibold text-warn"
                              : "inline-flex items-center rounded-full bg-success-bg px-2.5 py-0.5 text-[11px] font-semibold text-success"
                          }
                        >
                          {pda.paused ? "Revoked" : "Active"}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <a
                          href={pda.solscanUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-medium text-accent-text hover:underline"
                        >
                          View on Solscan
                          <ExternalLink className="size-3" />
                        </a>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Verified Onchain Transactions */}
          <div>
            <div>
              <h2 className="text-xl font-semibold tracking-[-0.02em] text-fg">
                Temper transactions on Solana Mainnet ({proof.transactions.length}), newest first
              </h2>
              <p className="mt-1 text-xs text-muted">
                Every confirmed transaction interacting with {proof.programId}, linked directly to
                Solscan.
              </p>
            </div>

            <div className="mt-4 overflow-x-auto rounded-card border border-line bg-surface shadow-card">
              <table className="w-full min-w-[740px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-line bg-bg-soft/70 text-[11px] font-semibold uppercase tracking-[0.04em] text-muted">
                    <th scope="col" className="px-4 py-3">#</th>
                    <th scope="col" className="px-4 py-3">Transaction</th>
                    <th scope="col" className="px-4 py-3">Signature</th>
                    <th scope="col" className="px-4 py-3">Slot</th>
                    <th scope="col" className="px-4 py-3">Time (UTC)</th>
                    <th scope="col" className="px-4 py-3 text-right">Explorer</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {proof.transactions.map((tx) => (
                    <tr key={tx.signature} className="transition-colors hover:bg-surface-2/60">
                      <td className="px-4 py-3 text-muted tabular-nums">{tx.index}</td>
                      <td className="px-4 py-3 font-medium text-fg">{tx.instruction}</td>
                      <td className="px-4 py-3 text-muted tabular-nums">
                        {shortAddr(tx.signature, 10, 8)}
                      </td>
                      <td className="px-4 py-3 text-muted tabular-nums">
                        {tx.slot.toLocaleString("en-US")}
                      </td>
                      <td className="px-4 py-3 text-muted tabular-nums">
                        {formatUtc(tx.timestampIso)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <a
                          href={tx.solscanUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-medium text-accent-text hover:underline"
                        >
                          View on Solscan
                          <ExternalLink className="size-3" />
                        </a>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
