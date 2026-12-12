import type { Metadata } from "next";
import {
  CURATED_EQUITY_POOLS,
  DEFAULT_GATE_THRESHOLDS,
  MarketDataClient,
  PINE_PRESETS,
  computeThresholdsFingerprint,
  sha256Hex,
  signGatePass,
  type GatePass,
  type XStockPoolConfig,
} from "@temper/core";
import { PageHeader } from "@/components/shell/page-header";
import {
  TerminalWorkspace,
  type TerminalTabKey,
} from "@/components/TerminalWorkspace";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Terminal",
  description:
    "Deploy automated Pine Script trading bots funded in SOL or USDC, inspect Solana tokenized equity CLMM depth, and stress-test Temper's onchain Risk Firewall.",
};

export default async function TerminalPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; pool?: string }>;
}) {
  const resolved = await searchParams;
  const rawTab = resolved.tab?.toLowerCase();
  const initialTab: TerminalTabKey =
    rawTab === "markets" || rawTab === "firewall" ? rawTab : "trading";

  const md = new MarketDataClient();
  const basePools = CURATED_EQUITY_POOLS;

  const hydratedPools: XStockPoolConfig[] = await Promise.all(
    basePools.map(async (pool) => {
      try {
        const meta = await md.getPoolMetadata(pool.poolAddress);
        return {
          ...pool,
          snapshotLiquidityUsd:
            meta.reserveInUsd > 0 ? meta.reserveInUsd : pool.snapshotLiquidityUsd,
          snapshotVolume24hUsd:
            meta.volume24hUsd > 0 ? meta.volume24hUsd : pool.snapshotVolume24hUsd,
        };
      } catch {
        return pool;
      }
    })
  );

  const requestedPool = resolved.pool?.trim();
  const defaultPool =
    (requestedPool
      ? hydratedPools.find((p) => p.poolAddress === requestedPool)
      : undefined) ?? hydratedPools[0]!;

  const guardedSource = PINE_PRESETS[1]?.source ?? PINE_PRESETS[0]!.source;
  const validScriptSha256 = sha256Hex(guardedSource);
  const thresholdsFingerprint = computeThresholdsFingerprint(DEFAULT_GATE_THRESHOLDS);

  const now = Date.now();
  const signedGatePasses: Record<string, GatePass> = {};
  const signedExpiredGatePasses: Record<string, GatePass> = {};
  const signedEditedShaGatePasses: Record<string, GatePass> = {};
  for (const pool of hydratedPools) {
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
    <div className="min-w-0 space-y-5">
      <PageHeader
        title="Terminal"
        description="Automated Solana tokenized-equity execution, live CLMM market depth, and deterministic pre-trade Risk Firewall."
        action={
          <span className="inline-flex items-center gap-2 rounded-full border border-line bg-surface-2 px-3 py-1 text-xs font-medium text-fg">
            <span className="size-1.5 rounded-full bg-success" />
            {md.hasLiveApiKey ? "Live Solana Telemetry" : "Fixture Telemetry"}
          </span>
        }
      />

      <TerminalWorkspace
        initialTab={initialTab}
        pools={hydratedPools}
        defaultPool={defaultPool}
        validScriptSha256={validScriptSha256}
        thresholdsFingerprint={thresholdsFingerprint}
        signedGatePasses={signedGatePasses}
        signedExpiredGatePasses={signedExpiredGatePasses}
        signedEditedShaGatePasses={signedEditedShaGatePasses}
      />
    </div>
  );
}
