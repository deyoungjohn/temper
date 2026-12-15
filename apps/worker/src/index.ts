import fs from "node:fs";
import path from "node:path";
import {
  MarketDataClient,
  VERIFIED_XSTOCKS_POOLS,
  getWorkerPublicConfig,
  runActiveBotsCycle,
} from "@temper/core";
import { MarketDataWsManager } from "./wsManager.js";

export { HeadlessBarEvaluator } from "./evaluator.js";
export { MarketDataWsManager } from "./wsManager.js";

/**
 * Load .env.local / .env from apps/web and repo root without overwriting already-exported
 * process.env keys. Ensures temper-worker always shares the exact secrets (TEMPER_BOT_ENCRYPTION_KEY,
 * MARKET_DATA_API_KEY, EXECUTION_WALLET_SECRET_KEY, TEMPER_LIVE_EXECUTION, SOLANA_RPC_URL)
 * that Next.js automatically loads for temper-web.
 */
function loadWorkerEnvFiles(): string[] {
  const cwd = process.cwd();
  const candidates = [
    path.resolve(cwd, "../web/.env.local"),
    path.resolve(cwd, "../../.env.local"),
    path.resolve(cwd, ".env.local"),
    path.resolve(cwd, "../web/.env"),
    path.resolve(cwd, "../../.env"),
    path.resolve(cwd, ".env"),
  ];
  const loaded: string[] = [];

  for (const filePath of candidates) {
    if (!fs.existsSync(filePath)) continue;
    try {
      const raw = fs.readFileSync(filePath, "utf8");
      for (const line of raw.split(/\r?\n/)) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith("#")) continue;
        const eqIdx = trimmed.indexOf("=");
        if (eqIdx <= 0) continue;
        const key = trimmed.slice(0, eqIdx).trim();
        if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) continue;
        if (process.env[key] !== undefined && process.env[key] !== "") continue;
        let val = trimmed.slice(eqIdx + 1).trim();
        if (
          (val.startsWith('"') && val.endsWith('"')) ||
          (val.startsWith("'") && val.endsWith("'"))
        ) {
          val = val.slice(1, -1);
        }
        process.env[key] = val;
      }
      loaded.push(path.relative(path.resolve(cwd, "../.."), filePath) || filePath);
    } catch {
      // Ignore unreadable env file candidate
    }
  }
  return loaded;
}

const ISO_PREFIX_RE = /^\[\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/;

function installTimestampedConsole(): void {
  const g = globalThis as Record<string, unknown>;
  if (g.__temperWorkerConsoleTimestamped) return;
  g.__temperWorkerConsoleTimestamped = true;

  for (const level of ["log", "info", "warn", "error"] as const) {
    const orig = console[level].bind(console);
    console[level] = (...args: unknown[]) => {
      const ts = `[${new Date().toISOString()}]`;
      if (typeof args[0] === "string") {
        if (ISO_PREFIX_RE.test(args[0])) {
          orig(...args);
        } else {
          orig(`${ts} ${args[0]}`, ...args.slice(1));
        }
      } else {
        orig(ts, ...args);
      }
    };
  }
}

const loadedEnvFiles = loadWorkerEnvFiles();

const BOT_POLL_INTERVAL_MS = Math.max(
  5_000,
  Number(process.env.TEMPER_BOT_POLL_INTERVAL_MS ?? 10_000)
);

async function main() {
  const client = new MarketDataClient();
  const budget = await client.getCreditBudget();
  const workerCfg = getWorkerPublicConfig();
  const primaryPools = VERIFIED_XSTOCKS_POOLS.filter((p) => p.tier === "primary").map(
    (p) => p.poolAddress
  );

  console.log(
    `[temper-worker] Initialized (${primaryPools.length} primary xStocks pools, tier=${budget.plan}, liveBots=${workerCfg.liveExecutionEnabled}, encKey=${Boolean(process.env.TEMPER_BOT_ENCRYPTION_KEY?.trim())}, envFiles=[${loadedEnvFiles.join(",")}], cluster=${workerCfg.rpcClusterLabel})`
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
  let cycleInFlight = false;
  const runCycle = async () => {
    if (cycleInFlight) return;
    cycleInFlight = true;
    try {
      const res = await runActiveBotsCycle();
      if (res.checked > 0) {
        console.log(
          `[temper-worker] Automated bot cycle complete (checked=${res.checked}, triggered=${res.executed})`
        );
      }
    } finally {
      cycleInFlight = false;
    }
  };

  void runCycle();
  setInterval(() => {
    void runCycle();
  }, BOT_POLL_INTERVAL_MS);
}

const isDirectRun =
  typeof process !== "undefined" &&
  (Boolean(process.env.pm_id) ||
    (Array.isArray(process.argv) && process.argv[1]?.endsWith("index.js")));

if (isDirectRun) {
  installTimestampedConsole();
  main().catch((err) => {
    console.error("[temper-worker] Fatal error:", err);
    process.exit(1);
  });
}
