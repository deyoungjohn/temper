import type { Metadata } from "next";
import { Activity, BarChart3, Layers, ShieldCheck } from "lucide-react";
import { CURATED_EQUITY_POOLS, MarketDataClient, type XStockPoolConfig } from "@temper/core";
import { ClmmDepthPanel } from "@/components/ClmmDepthPanel";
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
  title: "Equity Markets",
  description:
    "Curated Solana tokenized equity pools across xStocks and PreStocks with live liquidity, 24h volume, and interactive Jupiter depth & Auto-TWAP modeling.",
};

export default async function MarketsPage() {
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

  const totalLiquidity = hydratedPools.reduce((sum, p) => sum + p.snapshotLiquidityUsd, 0);
  const totalVolume24h = hydratedPools.reduce((sum, p) => sum + p.snapshotVolume24hUsd, 0);
  const xStocksCount = hydratedPools.filter((p) => p.issuer !== "PreStocks").length;
  const preStocksCount = hydratedPools.filter((p) => p.issuer === "PreStocks").length;
  const defaultPool = hydratedPools[0]!;
  const isLive = md.hasLiveApiKey;

  return (
    <div className="space-y-5">
      {/* Unified Header + Integrated 4-Metric Strip (no extra 4-card row below) */}
      <div className="rounded-card border border-line bg-surface px-5 py-4 shadow-card sm:px-6">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0">
            <h1 className="text-[22px] font-semibold tracking-[-0.025em] text-fg sm:text-[26px]">
              Equity Markets
            </h1>
            <p className="mt-0.5 max-w-2xl text-xs text-muted sm:text-sm">
              Curated Solana tokenized equity pools across xStocks &amp; PreStocks with live CLMM liquidity and Jupiter Auto-TWAP modeling.
            </p>
          </div>
          <div className="shrink-0">
            <MarketsGlassSearch pools={hydratedPools} />
          </div>
        </div>

        <div className="mt-3.5 grid grid-cols-2 gap-3 border-t border-line pt-3 lg:grid-cols-4 lg:gap-0 lg:divide-x lg:divide-line">
          <div className="flex items-center gap-2.5 lg:pr-4">
            <span className="flex size-7 shrink-0 items-center justify-center rounded-control border border-line bg-surface-2 text-muted">
              <Layers className="size-3.5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-muted">Verified Equities</div>
              <div className="flex items-baseline gap-1.5">
                <span className="font-mono text-base font-semibold text-fg tabular-nums">
                  {hydratedPools.length}
                </span>
                <span className="truncate text-[11px] text-muted">
                  {xStocksCount} xStocks · {preStocksCount} PreStocks
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5 lg:px-4">
            <span className="flex size-7 shrink-0 items-center justify-center rounded-control border border-line bg-surface-2 text-muted">
              <BarChart3 className="size-3.5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-muted">Aggregate Liquidity</div>
              <div className="flex items-baseline gap-1.5">
                <span className="font-mono text-base font-semibold text-fg tabular-nums">
                  {formatUsd(totalLiquidity)}
                </span>
                <span className="truncate text-[11px] text-muted">
                  {isLive ? "Live TVL" : "Fixture TVL"}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5 lg:px-4">
            <span className="flex size-7 shrink-0 items-center justify-center rounded-control border border-line bg-surface-2 text-muted">
              <Activity className="size-3.5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-muted">24h Volume</div>
              <div className="flex items-baseline gap-1.5">
                <span className="font-mono text-base font-semibold text-fg tabular-nums">
                  {formatUsd(totalVolume24h)}
                </span>
                <span className="truncate text-[11px] text-muted">
                  {isLive ? "Live 24h" : "Snapshot 24h"}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5 lg:pl-4">
            <span className="flex size-7 shrink-0 items-center justify-center rounded-control border border-line bg-surface-2 text-muted">
              <ShieldCheck className="size-3.5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-muted">Min Depth Floor</div>
              <div className="flex items-baseline gap-1.5">
                <span className="font-mono text-base font-semibold text-fg tabular-nums">
                  $250K
                </span>
                <span className="truncate text-[11px] text-muted">Firewall gate</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <SectionCard
        icon={Layers}
        title="Curated Solana Tokenized Equities Universe"
        description="Top on-chain tokenized equities across xStocks & PreStocks — 10 rows per page (≤10 rows/page invariant)."
      >
        <MarketsTable pools={hydratedPools} />
      </SectionCard>

      <SectionCard
        icon={Activity}
        title="Interactive CLMM Depth & Auto-TWAP Sizer"
        description={`Switch across all ${hydratedPools.length} curated equity pools, drag order size and slippage cap levers, and inspect live Jupiter Swap V1 impact.`}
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
