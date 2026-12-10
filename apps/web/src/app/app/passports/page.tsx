import Link from "next/link";
import { ArrowRight, CheckCircle2, FileCheck2, ShieldCheck } from "lucide-react";
import { listPassports } from "@temper/core";
import { PageHeader } from "@/components/shell/page-header";
import { KpiCard } from "@/components/shell/kpi-card";
import { SectionCard } from "@/components/shell/section-card";
import { PassportsTable } from "@/components/shell/passports-table";

export const dynamic = "force-dynamic";

const HONESTY_ROWS = [
  {
    claim: "Zero Lookahead / Repainting Static Check",
    category: "Enforced by Code",
    mechanism: "AST linter blocks GATE_PASS on any ERROR diagnostic.",
  },
  {
    claim: "70% Dev / 30% Unseen Holdout Split",
    category: "Enforced by Code",
    mechanism: "Deterministic slice in @temper/core evaluator; holdout metrics only.",
  },
  {
    claim: "Source-to-Gate Cryptographic Binding",
    category: "Enforced by Code",
    mechanism: "SHA-256(source) + thresholdsFingerprint verified before Firewall unlock.",
  },
  {
    claim: "Non-Custodial Execution (Zero Custom Anchor)",
    category: "Enforced by Code",
    mechanism: "Direct Jupiter v6 swap quotes + standard SPL Memo v2 program.",
  },
  {
    claim: "Historical Holdout Sharpe & Max Drawdown",
    category: "Measured (Not Guaranteed)",
    mechanism: "Computed on past Raydium OHLCV; future market regimes can diverge.",
  },
  {
    claim: "3-Way Shadow Reality Check & CLMM Slippage",
    category: "Measured (Point-in-Time)",
    mechanism: "Derived from live pool telemetry & Jupiter quotes at execution time.",
  },
];

export default function PassportsPage() {
  const passports = listPassports();

  return (
    <div className="space-y-5">
      <PageHeader
        title="Strategy Passports"
        description="Public shareable verification records binding a Pine Script SHA-256 digest to its 7-Point Pre-Flight Gate verdict and Solana Blink mirror endpoint."
        action={
          <Link
            href="/app"
            className="inline-flex items-center gap-1.5 rounded-control bg-accent px-3.5 py-2 text-xs font-medium text-accent-ink transition-colors hover:bg-accent-hover"
          >
            Mint Passport in Terminal
            <ArrowRight className="size-3.5" />
          </Link>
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
          sublabel="User-signed Jupiter v6 + Memo v2"
        />
      </div>

      <SectionCard
        icon={FileCheck2}
        title="Verified Strategy Passports & Solana Blinks"
        description="Click any passport to open its public shareable verification page or inspect its Solana Actions JSON."
      >
        <PassportsTable passports={passports} />
      </SectionCard>

      <SectionCard
        icon={ShieldCheck}
        title="Enforced-by-Code vs. Measured Honesty Table"
        description="Clear separation between hard deterministic invariants enforced by Temper and empirical market measurements."
      >
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-line text-xs uppercase text-muted">
              <tr>
                <th className="py-3 pr-4 font-medium">Property</th>
                <th className="px-4 py-3 font-medium">Classification</th>
                <th className="py-3 pl-4 font-medium">Verification Mechanism</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {HONESTY_ROWS.map((row) => (
                <tr key={row.claim} className="align-top">
                  <td className="py-3.5 pr-4 font-medium text-fg">{row.claim}</td>
                  <td className="px-4 py-3.5">
                    <span className="inline-flex rounded-full border border-line bg-surface-2 px-2.5 py-0.5 font-mono text-[11px] font-medium text-fg">
                      {row.category}
                    </span>
                  </td>
                  <td className="py-3.5 pl-4 text-xs text-muted">{row.mechanism}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SectionCard>
    </div>
  );
}
