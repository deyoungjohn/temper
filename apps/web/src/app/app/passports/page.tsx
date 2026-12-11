import type { Metadata } from "next";
import Link from "next/link";
import { CheckCircle2, FileCheck2, ShieldCheck } from "lucide-react";
import { listPassports } from "@temper/core";
import { PageHeader } from "@/components/shell/page-header";
import { KpiCard } from "@/components/shell/kpi-card";
import { SectionCard } from "@/components/shell/section-card";
import { PassportsTable } from "@/components/shell/passports-table";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Strategy Passports",
  description: "Verified SHA-256 Strategy Passports minted by Temper's 7-Point Pre-Flight Gate with Solana SPL Memo v2 anchoring.",
};

export default function PassportsPage() {
  const passports = listPassports();

  return (
    <div className="space-y-5">
      <PageHeader
        title="Strategy Passports"
        description="Public shareable verification records binding a Pine Script SHA-256 digest to its 7-Point Pre-Flight Gate verdict and Solana Blink mirror endpoint."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/docs"
              className="inline-flex items-center gap-1.5 rounded-control border border-line bg-surface px-3.5 py-2 text-xs font-medium text-fg transition-colors hover:bg-surface-2"
            >
              Enforced vs. Measured Spec
            </Link>
            <Link
              href="/app"
              className="inline-flex items-center gap-1.5 rounded-control bg-accent px-3.5 py-2 text-xs font-medium text-accent-ink transition-colors hover:bg-accent-hover"
            >
              Mint Passport in Terminal
            </Link>
          </div>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <KpiCard
          icon={FileCheck2}
          label="Active Passports"
          value={passports.length}
          sublabel="Public /passport/[id] + Blink"
        />
        <KpiCard
          icon={ShieldCheck}
          label="Gate Invariants"
          value="7 / 7"
          sublabel="All required for GATE_PASS"
        />
        <KpiCard
          icon={CheckCircle2}
          label="Custody Model"
          value="Zero"
          sublabel="User-signed Jupiter Swap V1 + Memo v2"
        />
      </div>

      <SectionCard
        icon={FileCheck2}
        title="Verified Strategy Passports & Solana Blinks"
        description="Click any passport to open its public shareable verification page, anchor its Memo on Solana, or inspect its Solana Actions JSON."
      >
        <PassportsTable passports={passports} />
      </SectionCard>
    </div>
  );
}
