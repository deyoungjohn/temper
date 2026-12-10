import { Activity, Cpu, Layers, ShieldCheck } from "lucide-react";
import { VERIFIED_XSTOCKS_POOLS, MarketDataClient } from "@temper/core";
import { PineTerminal } from "@/components/PineTerminal";
import { PageHeader } from "@/components/shell/page-header";
import { KpiCard } from "@/components/shell/kpi-card";

export const dynamic = "force-dynamic";

export default async function AppTerminalPage({
  searchParams,
}: {
  searchParams: Promise<{ pool?: string }>;
}) {
  const md = new MarketDataClient();
  const resolvedParams = await searchParams;
  const requestedPool = resolvedParams.pool?.trim();
  const primaryPools = VERIFIED_XSTOCKS_POOLS.filter((p) => p.tier === "primary");
  const matchedPool = requestedPool
    ? VERIFIED_XSTOCKS_POOLS.find((p) => p.poolAddress === requestedPool)
    : undefined;
  let initialPools = [...primaryPools];
  let defaultPool = matchedPool ?? primaryPools[0]!;
  if (requestedPool && !matchedPool && /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(requestedPool)) {
    const meta = await md.getPoolMetadata(requestedPool).catch(() => null);
    const ticker = meta?.baseSymbol || requestedPool.slice(0, 6);
    defaultPool = {
      ticker,
      pairLabel: meta?.name || `${ticker} / USDC`,
      dex: "Raydium CLMM",
      poolAddress: requestedPool,
      tier: "secondary",
      quoteSymbol: meta?.quoteSymbol?.toUpperCase() === "SOL" ? "SOL" : "USDC",
      snapshotLiquidityUsd: meta?.reserveInUsd ?? 0,
      snapshotVolume24hUsd: meta?.volume24hUsd ?? 0,
      globalRefSymbol: ticker,
    };
    initialPools = [defaultPool, ...primaryPools];
  } else if (matchedPool && !primaryPools.some((p) => p.poolAddress === matchedPool.poolAddress)) {
    initialPools = [matchedPool, ...primaryPools];
  }

  const [budget, basis, bars] = await Promise.all([
    md.getCreditBudget(),
    md.getBasisSnapshot(defaultPool.poolAddress),
    md.getPoolOhlcv(defaultPool.poolAddress, "1h"),
  ]);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Pine Terminal"
        description="Static Pine Script forensics, off-thread 70/30 OpenPineScript replay, 7-Point Pre-Flight Gate, and deterministic Risk Firewall."
        action={
          <span className="inline-flex items-center gap-2 rounded-full border border-line bg-surface-2 px-3 py-1 text-xs font-medium text-fg">
            <span className="size-1.5 rounded-full bg-fg" />
            {md.hasLiveApiKey ? "Live Solana Telemetry" : "Fixture Telemetry"}
          </span>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiCard
          icon={Layers}
          label="Verified Pools"
          value={primaryPools.length}
          sublabel="Raydium CLMM xStocks"
        />
        <KpiCard
          icon={Activity}
          label={`${defaultPool.ticker} Basis`}
          value={
            basis.basisBps !== null
              ? `${basis.basisBps >= 0 ? "+" : ""}${basis.basisBps.toFixed(1)} bps`
              : "N/A"
          }
          sublabel="Cap: ±75 bps"
        />
        <KpiCard
          icon={ShieldCheck}
          label="Risk Floor"
          value="$250K"
          sublabel="Min active CLMM liquidity"
        />
        <KpiCard
          icon={Cpu}
          label="Telemetry Credits"
          value={budget.currentRemainingMonthlyCredits.toLocaleString()}
          sublabel={`Plan: ${budget.plan}`}
        />
      </div>

      <PineTerminal
        pools={initialPools}
        initialPoolAddress={defaultPool.poolAddress}
        initialBars={bars}
        initialBasis={basis}
      />
    </div>
  );
}
