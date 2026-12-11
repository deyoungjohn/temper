import type { Metadata } from "next";
import { Activity, BarChart3, Layers, ShieldCheck } from "lucide-react";
import { CURATED_MARKETS_UNIVERSE, MarketDataClient, type XStockPoolConfig } from "@temper/core";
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

export const metadata: Metadata = {
  title: "Solana & xStocks Markets",
  description: "Verified Raydium CLMM tokenized equity pools with live liquidity, 24h volume, and interactive Jupiter depth & Auto-TWAP modeling.",
};

export default async function MarketsPage() {
  const md = new MarketDataClient();
  const basePools = CURATED_MARKETS_UNIVERSE;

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
        title="Solana & xStocks Markets"
        description="Curated Solana DEX blue-chips and verified xStocks CLMM pools with live liquidity, 24h volume, and interactive Jupiter depth & Auto-TWAP modeling."
        action={<MarketsGlassSearch pools={CURATED_MARKETS_UNIVERSE} />}
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiCard
          icon={Layers}
          label="Verified Pools"
          value={hydratedPools.length}
          sublabel="10 xStocks + 4 Solana blue-chips"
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
        title="Curated Solana & xStocks DEX Universe"
        description="Solana Onchain Telemetry — 5 rows per page (≤10 rows/page invariant)."
      >
        <MarketsTable pools={hydratedPools} />
      </SectionCard>

      <SectionCard
        icon={Activity}
        title="Interactive CLMM Depth & Auto-TWAP Sizer"
        description="Switch across all 14 curated Solana & xStocks pools, drag order size and slippage cap levers, and inspect live Jupiter Swap V1 impact."
      >
        <ClmmDepthPanel
          poolAddress={defaultPool.poolAddress}
          ticker={defaultPool.ticker}
          pools={hydratedPools}
        />
      </SectionCard>
    </div>
  );
}
