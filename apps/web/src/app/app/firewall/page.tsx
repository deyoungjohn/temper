import Link from "next/link";
import { ArrowRight, FileCheck2, Lock, ShieldAlert, ShieldCheck } from "lucide-react";
import {
  ALLOWLISTED_XSTOCKS_MINTS,
  DEFAULT_GATE_THRESHOLDS,
  PINE_PRESETS,
  VERIFIED_XSTOCKS_POOLS,
  computeThresholdsFingerprint,
  sha256Hex,
} from "@temper/core";
import { PageHeader } from "@/components/shell/page-header";
import { KpiCard } from "@/components/shell/kpi-card";
import { SectionCard } from "@/components/shell/section-card";
import { FirewallWorkbench } from "@/components/shell/firewall-workbench";

export default async function FirewallPage() {
  const allowlistedCount = Object.keys(ALLOWLISTED_XSTOCKS_MINTS).length;
  const xStocksCount = VERIFIED_XSTOCKS_POOLS.length;
  const guardedSource = PINE_PRESETS[1]?.source ?? PINE_PRESETS[0]!.source;
  const validScriptSha256 = await sha256Hex(guardedSource);
  const thresholdsFingerprint = await computeThresholdsFingerprint(DEFAULT_GATE_THRESHOLDS);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Risk Firewall"
        description="Stress-test Temper's deterministic pre-trade policy engine live against custom notional, basis spread, TVL, daily kill-switch, and GATE_PASS states."
        action={
          <Link
            href="/docs"
            className="inline-flex items-center gap-1.5 rounded-control border border-line bg-surface px-3.5 py-2 text-xs font-medium text-fg transition-colors hover:bg-surface-2"
          >
            Policy Spec &amp; Memo Schema in Docs
            <ArrowRight className="size-3.5" />
          </Link>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiCard
          icon={ShieldCheck}
          label="Basis Cap"
          value="±75 bps"
          sublabel="Pool vs. global ref"
        />
        <KpiCard
          icon={Lock}
          label="Liquidity Floor"
          value="$250K"
          sublabel="Active CLMM depth"
        />
        <KpiCard
          icon={ShieldAlert}
          label="Allowlisted Mints"
          value={allowlistedCount}
          sublabel={`${xStocksCount} xStocks + USDC & SOL`}
        />
        <KpiCard
          icon={FileCheck2}
          label="Audit Protocol"
          value="Memo v2"
          sublabel="Zero custom Anchor"
        />
      </div>

      <SectionCard
        icon={Lock}
        title="Interactive Pre-Trade Risk Firewall Workbench"
        description="Adjust any market or policy lever below to execute a real server-side POST /api/firewall/check and inspect the resulting block reason or SPL Memo v2 receipt."
      >
        <FirewallWorkbench
          pools={[...VERIFIED_XSTOCKS_POOLS]}
          validScriptSha256={validScriptSha256}
          thresholdsFingerprint={thresholdsFingerprint}
        />
      </SectionCard>
    </div>
  );
}
