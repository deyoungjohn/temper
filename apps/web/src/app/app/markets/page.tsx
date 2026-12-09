import { Activity, BarChart3, Layers, ShieldCheck } from "lucide-react";
import { VERIFIED_XSTOCKS_POOLS } from "@temper/core";
import { ClmmDepthPanel } from "@/components/ClmmDepthPanel";
import { PageHeader } from "@/components/shell/page-header";
import { KpiCard } from "@/components/shell/kpi-card";
import { SectionCard } from "@/components/shell/section-card";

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
        description="Solana Onchain Telemetry — only verified primary xStocks pools are allowlisted for execution."
      >
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-line text-xs uppercase text-muted">
              <tr>
                <th className="py-3 pr-4 font-medium">Ticker</th>
                <th className="px-4 py-3 font-medium">Pair</th>
                <th className="px-4 py-3 font-medium">Pool Address</th>
                <th className="px-4 py-3 text-right font-medium">Liquidity</th>
                <th className="py-3 pl-4 text-right font-medium">24h Volume</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {primaryPools.map((pool) => (
                <tr key={pool.poolAddress} className="hover:bg-surface-2/60">
                  <td className="py-3 pr-4 font-mono font-semibold text-fg">
                    {pool.ticker}
                  </td>
                  <td className="px-4 py-3 text-muted">{pool.pairLabel}</td>
                  <td className="px-4 py-3 font-mono text-xs text-muted">
                    {pool.poolAddress}
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-fg tabular-nums">
                    {formatUsd(pool.snapshotLiquidityUsd)}
                  </td>
                  <td className="py-3 pl-4 text-right font-mono text-fg tabular-nums">
                    {formatUsd(pool.snapshotVolume24hUsd)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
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
