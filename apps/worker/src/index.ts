import {
  MarketDataClient,
  VERIFIED_XSTOCKS_POOLS,
  getWorkerPublicConfig,
  runActiveBotsCycle,
} from "@temper/core";
import { MarketDataWsManager } from "./wsManager.js";

export { HeadlessBarEvaluator } from "./evaluator.js";
export { MarketDataWsManager } from "./wsManager.js";

const BOT_POLL_INTERVAL_MS = Math.max(
  15_000,
  Number(process.env.TEMPER_BOT_POLL_INTERVAL_MS ?? 60_000)
);

async function main() {
  const client = new MarketDataClient();
  const budget = await client.getCreditBudget();
  const workerCfg = getWorkerPublicConfig();
  const primaryPools = VERIFIED_XSTOCKS_POOLS.filter((p) => p.tier === "primary").map(
    (p) => p.poolAddress
  );

  console.log(
    `[temper-worker] Initialized (${primaryPools.length} primary xStocks pools, tier=${budget.plan}, liveBots=${workerCfg.liveExecutionEnabled}, cluster=${workerCfg.rpcClusterLabel})`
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

  // Automated trading bot scheduler (evaluates encrypted .pine bots & executes atomic firewall swaps)
  const runCycle = async () => {
    const res = await runActiveBotsCycle();
    if (res.checked > 0) {
      console.log(
        `[temper-worker] Automated bot cycle complete (checked=${res.checked}, triggered=${res.executed})`
      );
    }
  };

  void runCycle();
  setInterval(() => {
    void runCycle();
  }, BOT_POLL_INTERVAL_MS);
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
