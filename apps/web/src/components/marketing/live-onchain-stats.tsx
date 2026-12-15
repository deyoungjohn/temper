"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ScrollReveal } from "@/components/marketing/scroll-reveal";

interface ProofSummary {
  confirmedTransactions: number;
  guardedSwapsExecuted: number;
  policyPdasDeployed: number;
  activePolicyPdas: number;
}

const INITIAL_SUMMARY: ProofSummary = {
  confirmedTransactions: 91,
  guardedSwapsExecuted: 70,
  policyPdasDeployed: 15,
  activePolicyPdas: 12,
};

export function LiveOnchainStats() {
  const [summary, setSummary] = useState<ProofSummary>(INITIAL_SUMMARY);

  useEffect(() => {
    let active = true;
    fetch("/api/stats")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { summary?: ProofSummary } | null) => {
        if (active && data?.summary && data.summary.confirmedTransactions > 0) {
          setSummary(data.summary);
        }
      })
      .catch(() => {
        // Keep initial snapshot if RPC is temporarily unreachable
      });
    return () => {
      active = false;
    };
  }, []);

  const stats = [
    {
      value: summary.confirmedTransactions.toLocaleString("en-US"),
      label: "CONFIRMED MAINNET TXS",
    },
    {
      value: summary.guardedSwapsExecuted.toLocaleString("en-US"),
      label: "GUARDED SWAPS EXECUTED",
    },
    {
      value: summary.policyPdasDeployed.toLocaleString("en-US"),
      label: "POLICY PDAS DEPLOYED",
    },
    {
      value: "0%",
      label: "PROTOCOL & SWAP FEES",
    },
  ];

  return (
    <section className="border-b border-line bg-bg py-20">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <ScrollReveal>
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <h2 className="text-3xl font-bold leading-[1.08] tracking-[-0.03em] sm:text-5xl">
              <span className="block text-fg">Real Trades,</span>
              <span className="block text-muted">Guarded On Solana.</span>
            </h2>
            <Link
              href="/stats"
              className="inline-flex items-center gap-1.5 text-sm font-medium text-accent-text transition-colors hover:text-fg"
            >
              Every transaction
            </Link>
          </div>
        </ScrollReveal>

        <ScrollReveal delay={0.08}>
          <div className="mt-10 grid grid-cols-2 divide-y divide-line border-y border-line sm:grid-cols-2 lg:grid-cols-4 lg:divide-x lg:divide-y-0">
            {stats.map((item, idx) => (
              <div
                key={item.label}
                className={`px-5 py-8 sm:px-7 sm:py-10 ${
                  idx % 2 === 1 ? "border-l border-line lg:border-l-0" : ""
                }`}
              >
                <div className="text-4xl font-bold tracking-[-0.03em] text-fg tabular-nums sm:text-5xl">
                  {item.value}
                </div>
                <p className="mt-3 text-[11px] font-medium uppercase tracking-[0.12em] text-muted">
                  {item.label}
                </p>
              </div>
            ))}
          </div>

          <p className="mt-5 text-xs leading-relaxed text-muted">
            Live from Solana Mainnet: transactions executed through Temper&apos;s Anchor Risk
            Firewall (
            <a
              href="https://solscan.io/account/CepDtkCzjkvJxqYqU4djbYaUG3auV8gdwjAWeZWSuwL4"
              target="_blank"
              rel="noopener noreferrer"
              className="text-fg underline decoration-line underline-offset-2 hover:text-accent-text tabular-nums"
            >
              CepD…uwL4
            </a>
            ), updated every minute. Full verifiable ledger at{" "}
            <Link
              href="/stats"
              className="text-fg underline decoration-line underline-offset-2 hover:text-accent-text"
            >
              /stats
            </Link>{" "}
            and{" "}
            <Link
              href="/stats.json"
              className="text-fg underline decoration-line underline-offset-2 hover:text-accent-text"
            >
              /stats.json
            </Link>
            .
          </p>
        </ScrollReveal>
      </div>
    </section>
  );
}
