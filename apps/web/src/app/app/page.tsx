import type { Metadata } from "next";
import { CURATED_EQUITY_POOLS, MarketDataClient } from "@temper/core";
import { PineTerminal } from "@/components/PineTerminal";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Pine Terminal",
  description:
    "Write, lint, and replay Pine Script v5 strategies against live Solana tokenized equity pools with 70/30 holdout verification.",
};

export default async function AppTerminalPage({
  searchParams,
}: {
  searchParams: Promise<{ pool?: string }>;
}) {
  const md = new MarketDataClient();
  const resolvedParams = await searchParams;
  const requestedPool = resolvedParams.pool?.trim();
  const curatedPools = CURATED_EQUITY_POOLS;
  const matchedPool = requestedPool
    ? curatedPools.find((p) => p.poolAddress === requestedPool)
    : undefined;
  let initialPools = [...curatedPools];
  let defaultPool = matchedPool ?? curatedPools[0]!;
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
      issuer: "xStocks",
    };
    initialPools = [defaultPool, ...curatedPools];
  }

  const [basis, bars] = await Promise.all([
    md.getBasisSnapshot(defaultPool.poolAddress),
    md.getPoolOhlcv(defaultPool.poolAddress, "1h"),
  ]);

  return (
    <div className="min-w-0 space-y-3">
      {/* Ultra-compact Pine Terminal header bar so editor & chart stay above the fold */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-card border border-line bg-surface px-4 py-2.5 shadow-card">
        <div className="flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-0.5">
          <h1 className="text-base font-semibold tracking-[-0.02em] text-fg sm:text-lg">
            Pine Terminal
          </h1>
          <p className="truncate text-xs text-muted">
            Static Pine forensics, off-thread 70/30 holdout replay, 7-Point Gate &amp; Risk Firewall.
          </p>
        </div>
        <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-line bg-surface-2 px-2.5 py-1 text-[11px] font-medium text-fg">
          <span className="size-1.5 rounded-full bg-success" />
          {md.hasLiveApiKey ? "Live Solana Telemetry" : "Fixture Telemetry"}
        </span>
      </div>

      <PineTerminal
        pools={initialPools}
        initialPoolAddress={defaultPool.poolAddress}
        initialBars={bars}
        initialBasis={basis}
        headerKpis={{
          verifiedPoolCount: curatedPools.length,
        }}
      />
    </div>
  );
}
