import { Activity, BarChart3, Layers, ShieldCheck } from "lucide-react";
import { VERIFIED_XSTOCKS_POOLS } from "@temper/core";
import { ClmmDepthPanel } from "@/components/ClmmDepthPanel";
import { PageHeader } from "@/components/shell/page-header";
import { KpiCard } from "@/components/shell/kpi-card";
import { SectionCard } from "@/components/shell/section-card";
import { MarketsTable } from "@/components/shell/markets-table";

function formatUsd(n: number): string {
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000) return `$${(n / 1_000).toFixed(0)}K`;
  return `$${n.toFixed(2)}`;
}

export default function MarketsPage() {
  const primaryPools = VERIFIED_XSTOCKS_POOLS.filter((p) => p.tier === "primary");
  const totalLiquidity = primaryPools.reduce(
    (sum, p) => sum + p.snapshotLiquidityUsd,
    0
  );
  const totalVolume24h = primaryPools.reduce(
    (sum, p) => sum + p.snapshotVolume24hUsd,
    0
  );
  const defaultPool = primaryPools[0]!;

  return (
    <div className="space-y-5">
      <PageHeader
        title="xStocks Markets"
        description="Verified Raydium CLMM tokenized equity pools with live liquidity snapshots, 24h volume, and interactive depth & Auto-TWAP modeling."
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiCard
          icon={Layers}
          label="Verified Pools"
          value={primaryPools.length}
          sublabel="Ondo *on excluded"
        />
        <KpiCard
          icon={BarChart3}
          label="Aggregate Liquidity"
          value={formatUsd(totalLiquidity)}
          sublabel="Snapshot CLMM TVL"
        />
        <KpiCard
          icon={Activity}
          label="24h Volume"
          value={formatUsd(totalVolume24h)}
          sublabel="Raydium CLMM pairs"
        />
        <KpiCard
          icon={ShieldCheck}
          label="Min Depth Floor"
          value="$250K"
          sublabel="Firewall liquidity gate"
        />
      </div>

      <SectionCard
        icon={Layers}
        title="Verified Solana xStocks Raydium CLMM Universe"
        description="Solana Onchain Telemetry — paginated strictly at ≤10 rows per page."
      >
        <MarketsTable pools={primaryPools} />
      </SectionCard>

      <SectionCard
        icon={Activity}
        title={`Interactive CLMM Depth & Auto-TWAP (${defaultPool.ticker})`}
        description="Simulate order impact across concentrated liquidity ticks and preview sliced TWAP recommendations."
      >
        <ClmmDepthPanel
          poolAddress={defaultPool.poolAddress}
          ticker={defaultPool.ticker}
        />
      </SectionCard>
    </div>
  );
}
