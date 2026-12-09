import { CoinGeckoClient, VERIFIED_XSTOCKS_POOLS } from "@temper/core";

export async function bootWorker(): Promise<void> {
  const client = new CoinGeckoClient();
  const budget = await client.getCreditBudget();
  console.log(
    `[temper-worker] Initialized (${VERIFIED_XSTOCKS_POOLS.length} xStocks pools tracked, CoinGecko plan=${budget.plan}, source=${budget.source})`
  );
}

if (import.meta.url === `file://${process.argv[1]}`) {
  bootWorker().catch((err) => {
    console.error("[temper-worker] Fatal startup error:", err);
    process.exit(1);
  });
}
