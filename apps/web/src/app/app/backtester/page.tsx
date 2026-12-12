import type { Metadata } from "next";
import {
  MarketDataClient,
  PINE_PRESETS,
  VERIFIED_XSTOCKS_POOLS,
  lintPineScript,
  listPassports,
  sha256Hex,
} from "@temper/core";
import { PageHeader } from "@/components/shell/page-header";
import type { StrategyRegistryRow } from "@/components/shell/strategies-table";
import {
  BacktesterWorkspace,
  type BacktesterTabKey,
} from "@/components/BacktesterWorkspace";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Backtester",
  description:
    "Write or upload Pine Script v5 strategies, replay 70/30 out-of-sample Solana candles in a Web Worker, pass the 7-Point Preflight Gate, and mint Strategy Passports.",
};

export default async function BacktesterPage({
  searchParams,
}: {
  searchParams: Promise<{ pool?: string; tab?: string }>;
}) {
  const md = new MarketDataClient();
  const resolvedParams = await searchParams;
  const rawTab = resolvedParams.tab?.toLowerCase();
  const initialTab: BacktesterTabKey =
    rawTab === "strategies" || rawTab === "passports" ? rawTab : "ide";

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

  const strategyRows: StrategyRegistryRow[] = await Promise.all(
    PINE_PRESETS.map(async (preset) => {
      const lint = lintPineScript(preset.source);
      const hash = await sha256Hex(preset.source);
      return {
        id: preset.id,
        name: preset.name,
        description: preset.description,
        hash,
        errors: lint.errorCount,
        warnings: lint.warningCount,
        diagnostics: lint.diagnostics.map((d) => ({
          ruleId: d.ruleId,
          severity: d.severity,
          line: d.line,
          message: d.message,
        })),
      };
    })
  );

  const passports = listPassports();

  return (
    <div className="min-w-0 space-y-5">
      <PageHeader
        title="Backtester"
        description="Static Pine Script forensics, off-thread 70/30 OpenPineScript replay, 7-Point Preflight Gate, strategy presets, and verified Strategy Passports."
        action={
          <span className="inline-flex items-center gap-2 rounded-full border border-line bg-surface-2 px-3 py-1 text-xs font-medium text-fg">
            <span className="size-1.5 rounded-full bg-success" />
            {md.hasLiveApiKey ? "Live Solana Telemetry" : "Fixture Telemetry"}
          </span>
        }
      />

      <BacktesterWorkspace
        initialTab={initialTab}
        pools={initialPools}
        initialPoolAddress={defaultPool.poolAddress}
        initialBars={bars}
        initialBasis={basis}
        verifiedPoolCount={verifiedPools.length}
        strategyRows={strategyRows}
        passports={passports}
      />
    </div>
  );
}
