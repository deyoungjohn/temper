import type { Metadata } from "next";
import Link from "next/link";
import { FileCheck2, Lock, ShieldAlert, ShieldCheck } from "lucide-react";
import {
  ALLOWLISTED_ALL_MINTS,
  CURATED_EQUITY_POOLS,
  DEFAULT_GATE_THRESHOLDS,
  PINE_PRESETS,
  computeThresholdsFingerprint,
  sha256Hex,
  signGatePass,
  type GatePass,
} from "@temper/core";
import { PageHeader } from "@/components/shell/page-header";
import { KpiCard } from "@/components/shell/kpi-card";
import { SectionCard } from "@/components/shell/section-card";
import { FirewallWorkbench } from "@/components/shell/firewall-workbench";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Risk Firewall",
  description: "Interactive pre-trade policy workbench testing notional limits, basis caps, CLMM depth floors, kill-switches, and GATE_PASS verification.",
};

export default async function FirewallPage() {
  const allowlistedCount = Object.keys(ALLOWLISTED_ALL_MINTS).length;
  const xStocksCount = CURATED_EQUITY_POOLS.filter((p) => p.issuer !== "PreStocks").length;
  const preStocksCount = CURATED_EQUITY_POOLS.filter((p) => p.issuer === "PreStocks").length;
  const guardedSource = PINE_PRESETS[1]?.source ?? PINE_PRESETS[0]!.source;
  const validScriptSha256 = sha256Hex(guardedSource);
  const thresholdsFingerprint = computeThresholdsFingerprint(DEFAULT_GATE_THRESHOLDS);

  const now = Date.now();
  const signedGatePasses: Record<string, GatePass> = {};
  for (const pool of CURATED_EQUITY_POOLS) {
    const unsignedPass: Omit<GatePass, "signature"> = {
      id: `gp_workbench_${pool.poolAddress.slice(0, 6)}`,
      scriptSha256: validScriptSha256,
      poolAddress: pool.poolAddress,
      thresholdsFingerprint,
      issuedAt: new Date(now - 60_000).toISOString(),
      expiresAt: new Date(now + 24 * 3600_000).toISOString(),
      status: "ACTIVE",
    };
    signedGatePasses[pool.poolAddress] = {
      ...unsignedPass,
      signature: signGatePass(unsignedPass),
    };
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Risk Firewall"
        description="Stress-test Temper's deterministic pre-trade policy engine live against custom notional, basis spread, TVL, daily kill-switch, and GATE_PASS states."
        action={
          <Link
            href="/docs"
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-control border border-line bg-surface px-3.5 py-2 text-xs font-medium text-fg transition-colors hover:bg-surface-2"
          >
            Policy Spec &amp; Memo Schema in Docs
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
          sublabel={`${xStocksCount} xStocks + ${preStocksCount} PreStocks + quote mints`}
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
          pools={[...CURATED_EQUITY_POOLS]}
          validScriptSha256={validScriptSha256}
          thresholdsFingerprint={thresholdsFingerprint}
          signedGatePasses={signedGatePasses}
        />
      </SectionCard>
    </div>
  );
}
