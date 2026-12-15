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
import { SectionCard } from "@/components/shell/section-card";
import { FirewallWorkbench } from "@/components/shell/firewall-workbench";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Risk Firewall",
  description:
    "Interactive pre-trade policy workbench testing notional limits, basis caps, CLMM depth floors, kill-switches, and Gate Pass verification.",
};

export default async function FirewallPage() {
  const allowlistedCount = Object.keys(ALLOWLISTED_ALL_MINTS).length;
  const xStocksCount = CURATED_EQUITY_POOLS.filter((p) => (p.issuer ?? "xStocks") === "xStocks").length;
  const backpackCount = CURATED_EQUITY_POOLS.filter((p) => p.issuer === "Backpack").length;
  const preStocksCount = CURATED_EQUITY_POOLS.filter((p) => p.issuer === "PreStocks").length;
  const guardedSource = PINE_PRESETS[1]?.source ?? PINE_PRESETS[0]!.source;
  const validScriptSha256 = sha256Hex(guardedSource);
  const thresholdsFingerprint = computeThresholdsFingerprint(DEFAULT_GATE_THRESHOLDS);

  const now = Date.now();
  const signedGatePasses: Record<string, GatePass> = {};
  const signedExpiredGatePasses: Record<string, GatePass> = {};
  const signedEditedShaGatePasses: Record<string, GatePass> = {};
  for (const pool of CURATED_EQUITY_POOLS) {
    const validUnsigned: Omit<GatePass, "signature"> = {
      id: `gp_workbench_${pool.poolAddress.slice(0, 6)}`,
      scriptSha256: validScriptSha256,
      poolAddress: pool.poolAddress,
      thresholdsFingerprint,
      issuedAt: new Date(now - 60_000).toISOString(),
      expiresAt: new Date(now + 24 * 3600_000).toISOString(),
      status: "ACTIVE",
    };
    signedGatePasses[pool.poolAddress] = {
      ...validUnsigned,
      signature: signGatePass(validUnsigned),
    };

    const expiredUnsigned: Omit<GatePass, "signature"> = {
      ...validUnsigned,
      issuedAt: new Date(now - 48 * 3600_000).toISOString(),
      expiresAt: new Date(now - 24 * 3600_000).toISOString(),
    };
    signedExpiredGatePasses[pool.poolAddress] = {
      ...expiredUnsigned,
      signature: signGatePass(expiredUnsigned),
    };

    const editedUnsigned: Omit<GatePass, "signature"> = {
      ...validUnsigned,
      scriptSha256: "0".repeat(64),
    };
    signedEditedShaGatePasses[pool.poolAddress] = {
      ...editedUnsigned,
      signature: signGatePass(editedUnsigned),
    };
  }

  return (
    <div className="space-y-4">
      {/* Compact Unified Header + Integrated 4-Metric Strip (no separate 4-card row below) */}
      <div className="rounded-card border border-line bg-surface px-5 py-4 shadow-card sm:px-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <h1 className="text-[22px] font-semibold tracking-[-0.025em] text-fg sm:text-[26px]">
              Risk Firewall
            </h1>
            <p className="mt-0.5 max-w-2xl text-xs font-caption text-muted sm:text-sm">
              Stress-test Temper&apos;s deterministic pre-trade policy engine live against custom notional, basis spread, TVL, daily kill-switch, and Gate Pass states.
            </p>
          </div>
          <Link
            href="/docs"
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-control border border-line bg-surface-2 px-3.5 py-2 text-xs font-semibold text-fg transition-colors hover:bg-surface"
          >
            Policy Spec &amp; Memo Schema in Docs
          </Link>
        </div>

        <div className="mt-3.5 grid grid-cols-2 gap-3 border-t border-line pt-3 lg:grid-cols-4 lg:gap-0 lg:divide-x lg:divide-line">
          <div className="flex items-center gap-2.5 lg:pr-4">
            <span className="flex size-7 shrink-0 items-center justify-center rounded-control border border-line bg-surface-2 text-muted">
              <ShieldCheck className="size-3.5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <div className="text-[11px] font-caption text-muted">Basis Cap</div>
              <div className="flex items-baseline gap-1.5">
                <span className="text-base font-semibold text-fg tabular-nums">±75 bps</span>
                <span className="truncate text-[11px] font-caption text-muted">Pool vs. global ref</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5 lg:px-4">
            <span className="flex size-7 shrink-0 items-center justify-center rounded-control border border-line bg-surface-2 text-muted">
              <Lock className="size-3.5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <div className="text-[11px] font-caption text-muted">Liquidity Floor</div>
              <div className="flex items-baseline gap-1.5">
                <span className="text-base font-semibold text-fg tabular-nums">$250K</span>
                <span className="truncate text-[11px] font-caption text-muted">Active CLMM depth</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5 lg:px-4">
            <span className="flex size-7 shrink-0 items-center justify-center rounded-control border border-line bg-surface-2 text-muted">
              <ShieldAlert className="size-3.5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <div className="text-[11px] font-caption text-muted">Allowlisted Mints</div>
              <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
                <span className="text-base font-semibold text-fg tabular-nums">
                  {allowlistedCount}
                </span>
                <span className="text-[11px] font-caption leading-snug text-muted">
                  {xStocksCount} xStocks · {backpackCount} Backpack · {preStocksCount} PreStocks + USDC &amp; SOL
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5 lg:pl-4">
            <span className="flex size-7 shrink-0 items-center justify-center rounded-control border border-line bg-surface-2 text-muted">
              <FileCheck2 className="size-3.5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <div className="text-[11px] font-caption text-muted">Audit Protocol</div>
              <div className="flex items-baseline gap-1.5">
                <span className="text-base font-semibold text-fg">Policy PDA</span>
                <span className="truncate text-[11px] font-caption text-muted">Onchain Anchor guard</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <SectionCard
        icon={Lock}
        title="Interactive Pre-Trade Risk Firewall Workbench"
        description="Adjust any market or policy lever below to run a live server-side Risk Firewall check and inspect the resulting block reason or SPL Memo v2 receipt."
      >
        <FirewallWorkbench
          pools={[...CURATED_EQUITY_POOLS]}
          validScriptSha256={validScriptSha256}
          thresholdsFingerprint={thresholdsFingerprint}
          signedGatePasses={signedGatePasses}
          signedExpiredGatePasses={signedExpiredGatePasses}
          signedEditedShaGatePasses={signedEditedShaGatePasses}
        />
      </SectionCard>
    </div>
  );
}
