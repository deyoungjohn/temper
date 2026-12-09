import { VERIFIED_XSTOCKS_POOLS, MarketDataClient } from "@temper/core";
import { PineTerminal } from "../components/PineTerminal";

export const dynamic = "force-dynamic";

function formatUsd(n: number): string {
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000) return `$${(n / 1_000).toFixed(0)}K`;
  return `$${n.toFixed(2)}`;
}

export default async function HomePage() {
  const cg = new MarketDataClient();
  const primaryPools = VERIFIED_XSTOCKS_POOLS.filter((p) => p.tier === "primary");
  const defaultPool = primaryPools[0]!;

  const [budget, basis, bars] = await Promise.all([
    cg.getCreditBudget(),
    cg.getBasisSnapshot(defaultPool.poolAddress),
    cg.getPoolOhlcv(defaultPool.poolAddress, "1h"),
  ]);

  return (
    <main className="mx-auto max-w-7xl px-6 py-8">
      <header className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-5">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-semibold tracking-tight text-white">Temper Terminal</h1>
            <span className="rounded-full border border-sky-500/30 bg-sky-500/10 px-2.5 py-0.5 text-xs font-medium text-sky-300">
              Phase 4 · Risk Firewall &amp; Solana Execution
            </span>
          </div>
          <p className="mt-1 text-sm text-slate-400">
            Static Pine Script forensics, off-thread OpenPineScript replay &amp; Market Data Solana xStocks market telemetry.
          </p>
        </div>
        <div className="text-right text-xs text-slate-400">
          <div className="font-medium text-slate-200">Solana Onchain Telemetry</div>
          <div>
            {cg.hasLiveApiKey ? "Live API" : "Fixture Mode"} · Plan: {budget.plan} · Remaining:{" "}
            {budget.currentRemainingMonthlyCredits.toLocaleString()} credits
          </div>
        </div>
      </header>

      <PineTerminal
        pools={primaryPools}
        initialPoolAddress={defaultPool.poolAddress}
        initialBars={bars}
        initialBasis={basis}
      />

      <section className="mt-8 overflow-hidden rounded-xl border border-slate-800 bg-slate-900/50">
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-3">
          <h2 className="text-sm font-medium text-white">
            Verified Solana xStocks Raydium CLMM Universe (Ondo *on excluded)
          </h2>
          <span className="text-xs text-slate-400">Solana Onchain Telemetry</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-800 text-xs uppercase text-slate-400">
              <tr>
                <th className="px-5 py-3">Ticker</th>
                <th className="px-5 py-3">Pair</th>
                <th className="px-5 py-3">Pool Address</th>
                <th className="px-5 py-3 text-right">Liquidity</th>
                <th className="px-5 py-3 text-right">24h Volume</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {primaryPools.map((pool) => (
                <tr key={pool.poolAddress} className="hover:bg-slate-800/40">
                  <td className="px-5 py-3 font-semibold text-white">{pool.ticker}</td>
                  <td className="px-5 py-3 text-slate-300">{pool.pairLabel}</td>
                  <td className="px-5 py-3 font-mono text-xs text-slate-400">{pool.poolAddress}</td>
                  <td className="px-5 py-3 text-right text-slate-200">
                    {formatUsd(pool.snapshotLiquidityUsd)}
                  </td>
                  <td className="px-5 py-3 text-right text-slate-200">
                    {formatUsd(pool.snapshotVolume24hUsd)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}
