import type { Metadata } from "next";
import { VERIFIED_XSTOCKS_POOLS, MarketDataClient } from "@temper/core";
import { PineTerminal } from "@/components/PineTerminal";
import { PageHeader } from "@/components/shell/page-header";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Pine Terminal",
  description: "Write, lint, and replay Pine Script v5 strategies against live Solana xStocks CLMM candles with 70/30 holdout verification.",
};

export default async function AppTerminalPage({
  searchParams,
}: {
  searchParams: Promise<{ pool?: string }>;
}) {
  const md = new MarketDataClient();
  const resolvedParams = await searchParams;
  const requestedPool = resolvedParams.pool?.trim();
  const verifiedPools = VERIFIED_XSTOCKS_POOLS;
  const matchedPool = requestedPool
    ? verifiedPools.find((p) => p.poolAddress === requestedPool)
    : undefined;
  let initialPools = [...verifiedPools];
  let defaultPool = matchedPool ?? verifiedPools[0]!;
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
    initialPools = [defaultPool, ...verifiedPools];
  }

  const [basis, bars] = await Promise.all([
    md.getBasisSnapshot(defaultPool.poolAddress),
    md.getPoolOhlcv(defaultPool.poolAddress, "1h"),
  ]);

  return (
    <div className="min-w-0 space-y-5">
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

      <PineTerminal
        pools={initialPools}
        initialPoolAddress={defaultPool.poolAddress}
        initialBars={bars}
        initialBasis={basis}
        headerKpis={{
          verifiedPoolCount: verifiedPools.length,
        }}
      />
    </div>
  );
}
