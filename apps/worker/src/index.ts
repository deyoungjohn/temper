import { MarketDataClient, VERIFIED_XSTOCKS_POOLS } from "@temper/core";
import { MarketDataWsManager } from "./wsManager.js";

export { HeadlessBarEvaluator } from "./evaluator.js";
export { MarketDataWsManager } from "./wsManager.js";

async function main() {
  const client = new MarketDataClient();
  const budget = await client.getCreditBudget();
  const primaryPools = VERIFIED_XSTOCKS_POOLS.filter((p) => p.tier === "primary").map(
    (p) => p.poolAddress
  );

  console.log(
    `[temper-worker] Initialized (${primaryPools.length} primary xStocks pools tracked, tier=${budget.plan}, source=${budget.source})`
  );

  const wsManager = new MarketDataWsManager({
    poolAddresses: primaryPools,
    onTick: (tick) => {
      console.log(
        `[temper-worker] ${tick.channel} tick ${tick.poolAddress.slice(0, 8)} @ $${tick.priceUsd}`
      );
    },
  });

  wsManager.start();
}

const isDirectRun =
  typeof process !== "undefined" &&
  Array.isArray(process.argv) &&
  process.argv[1]?.endsWith("index.js");

if (isDirectRun) {
  main().catch((err) => {
    console.error("[temper-worker] Fatal error:", err);
    process.exit(1);
  });
}
