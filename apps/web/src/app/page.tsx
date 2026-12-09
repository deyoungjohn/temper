import { VERIFIED_XSTOCKS_POOLS, CoinGeckoClient } from "@temper/core";

export const dynamic = "force-dynamic";

function formatUsd(n: number): string {
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000) return `$${(n / 1_000).toFixed(0)}K`;
  return `$${n.toFixed(2)}`;
}

export default async function HomePage() {
  const cg = new CoinGeckoClient();
  const [budget, basis] = await Promise.all([
    cg.getCreditBudget(),
    cg.getBasisSnapshot(VERIFIED_XSTOCKS_POOLS[0].poolAddress),
  ]);

  const primaryPools = VERIFIED_XSTOCKS_POOLS.filter((p) => p.tier === "primary");

  return (
    <main className="mx-auto max-w-6xl px-6 py-10">
      <header className="mb-8 flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-6">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-semibold tracking-tight text-white">Temper Terminal</h1>
            <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-xs font-medium text-emerald-300">
              Phase 1 · CoinGecko Data Layer
            </span>
          </div>
          <p className="mt-1 text-sm text-slate-400">
            Pine Script execution, Raydium CLMM depth modeling &amp; 24/7 autonomous risk firewall for Solana xStocks.
          </p>
        </div>
        <div className="text-right text-xs text-slate-400">
          <div className="font-medium text-slate-200">Data by CoinGecko API</div>
          <div>
            Plan: {budget.plan} · Remaining: {budget.currentRemainingMonthlyCredits.toLocaleString()} credits
          </div>
        </div>
      </header>

      <section className="mb-8 grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
          <div className="text-xs uppercase tracking-wider text-slate-400">Default Universe</div>
          <div className="mt-1 text-lg font-semibold text-white">{primaryPools.length} Primary xStocks Pools</div>
          <div className="mt-1 text-xs text-slate-400">Backed/Kraken Raydium CLMM · Ondo *on excluded</div>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
          <div className="text-xs uppercase tracking-wider text-slate-400">NVDAx / USDC Basis Spread</div>
          <div className="mt-1 text-lg font-semibold text-amber-300">{basis.basisBps.toFixed(2)} bps</div>
          <div className="mt-1 text-xs text-slate-400">
            Solana ${basis.solanaPoolPriceUsd.toFixed(2)} vs Global ${basis.globalRefPriceUsd.toFixed(2)} ({basis.regime})
          </div>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
          <div className="text-xs uppercase tracking-wider text-slate-400">Data Source Mode</div>
          <div className="mt-1 text-lg font-semibold text-sky-300">
            {cg.hasLiveApiKey ? "Live CoinGecko API" : "Deterministic Fixtures"}
          </div>
          <div className="mt-1 text-xs text-slate-400">Server-only CG_PRO_API_KEY + Redis TTL cache</div>
        </div>
      </section>

      <section className="overflow-hidden rounded-xl border border-slate-800 bg-slate-900/50">
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-3">
          <h2 className="text-sm font-medium text-white">Verified Solana xStocks Raydium CLMM Universe</h2>
          <span className="text-xs text-slate-400">Data by CoinGecko API</span>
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
                  <td className="px-5 py-3 text-right text-slate-200">{formatUsd(pool.snapshotLiquidityUsd)}</td>
                  <td className="px-5 py-3 text-right text-slate-200">{formatUsd(pool.snapshotVolume24hUsd)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}
