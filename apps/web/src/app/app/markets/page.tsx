import { Activity, BarChart3, Layers, ShieldCheck } from "lucide-react";
import { MarketDataClient, VERIFIED_XSTOCKS_POOLS, type XStockPoolConfig } from "@temper/core";
import { ClmmDepthPanel } from "@/components/ClmmDepthPanel";
import { PageHeader } from "@/components/shell/page-header";
import { KpiCard } from "@/components/shell/kpi-card";
import { SectionCard } from "@/components/shell/section-card";
import { MarketsTable } from "@/components/shell/markets-table";
import { MarketsGlassSearch } from "@/components/MarketsGlassSearch";

export const dynamic = "force-dynamic";

function formatUsd(n: number): string {
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000) return `$${(n / 1_000).toFixed(0)}K`;
  return `$${n.toFixed(2)}`;
}

export default async function MarketsPage() {
  const md = new MarketDataClient();
  const basePools = VERIFIED_XSTOCKS_POOLS.filter((p) => p.tier === "primary");

  const hydratedPools: XStockPoolConfig[] = await Promise.all(
    basePools.map(async (pool) => {
      try {
        const meta = await md.getPoolMetadata(pool.poolAddress);
        return {
          ...pool,
          snapshotLiquidityUsd: meta.reserveInUsd > 0 ? meta.reserveInUsd : pool.snapshotLiquidityUsd,
          snapshotVolume24hUsd: meta.volume24hUsd > 0 ? meta.volume24hUsd : pool.snapshotVolume24hUsd,
        };
      } catch {
        return pool;
      }
    })
  );

  const totalLiquidity = hydratedPools.reduce((sum, p) => sum + p.snapshotLiquidityUsd, 0);
  const totalVolume24h = hydratedPools.reduce((sum, p) => sum + p.snapshotVolume24hUsd, 0);
  const defaultPool = hydratedPools[0]!;
  const isLive = md.hasLiveApiKey;

  return (
    <div className="space-y-5">
      <PageHeader
        title="xStocks Markets"
        description="Verified Raydium CLMM tokenized equity pools with live liquidity, 24h volume, and interactive Jupiter depth & Auto-TWAP modeling."
        action={<MarketsGlassSearch pools={VERIFIED_XSTOCKS_POOLS} />}
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiCard
          icon={Layers}
          label="Verified Pools"
          value={hydratedPools.length}
          sublabel="Primary Raydium CLMM"
        />
        <KpiCard
          icon={BarChart3}
          label="Aggregate Liquidity"
          value={formatUsd(totalLiquidity)}
          sublabel={isLive ? "Live CLMM TVL" : "Fixture CLMM TVL"}
        />
        <KpiCard
          icon={Activity}
          label="24h Volume"
          value={formatUsd(totalVolume24h)}
          sublabel={isLive ? "Live 24h Raydium volume" : "Fixture 24h volume"}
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
        <MarketsTable pools={hydratedPools} />
      </SectionCard>

      <SectionCard
        icon={Activity}
        title={`Interactive CLMM Depth & Auto-TWAP (${defaultPool.ticker})`}
        description="Live Jupiter Swap V1 quote ladder across $100 to $50,000 order sizes with automatic TWAP slicing."
      >
        <ClmmDepthPanel
          poolAddress={defaultPool.poolAddress}
          ticker={defaultPool.ticker}
        />
      </SectionCard>
    </div>
  );
}
