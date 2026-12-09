import fs from "node:fs";
import path from "node:path";
import { classifyMarketRegime, computeBasisBps } from "./basis.js";
import { findVerifiedPool, VERIFIED_XSTOCKS_POOLS } from "./registry.js";
import type { BasisSnapshot, OhlcvBar, PoolMetadata, PoolTrade } from "./types.js";

function resolveFixturesDir(): string {
  const candidates = [
    path.resolve(process.cwd(), "fixtures"),
    path.resolve(process.cwd(), "..", "fixtures"),
    path.resolve(process.cwd(), "..", "..", "fixtures"),
  ];
  for (const dir of candidates) {
    if (fs.existsSync(dir)) return dir;
  }
  throw new Error(`Unable to locate Temper fixtures directory from cwd=${process.cwd()}`);
}

interface RawOhlcvFixture {
  poolAddress: string;
  ticker: string;
  timeframe: string;
  ohlcv_list: [number, number, number, number, number, number][];
}

interface RawTradesFixture {
  poolAddress: string;
  trades: PoolTrade[];
}

interface RawBasisFixture {
  poolAddress: string;
  ticker: string;
  solanaPoolPriceUsd: number;
  globalRefPriceUsd: number;
  timestampSec: number;
  reserveInUsd: number;
  volume24hUsd: number;
}

export function loadFixtureOhlcv(poolAddress: string): OhlcvBar[] {
  const dir = resolveFixturesDir();
  const pool = findVerifiedPool(poolAddress);
  const ticker = pool?.ticker.toLowerCase() ?? "nvdax";
  const specific = path.join(dir, `${ticker}-ohlcv-1h.json`);
  const fallback = path.join(dir, "nvdax-ohlcv-1h.json");
  const target = fs.existsSync(specific) ? specific : fallback;
  const raw = JSON.parse(fs.readFileSync(target, "utf8")) as RawOhlcvFixture;
  return raw.ohlcv_list.map(([timestampSec, open, high, low, close, volumeUsd]) => ({
    timestampSec,
    open,
    high,
    low,
    close,
    volumeUsd,
    regime: classifyMarketRegime(timestampSec),
  }));
}

export function loadFixturePoolMetadata(poolAddress: string): PoolMetadata {
  const pool = findVerifiedPool(poolAddress) ?? VERIFIED_XSTOCKS_POOLS[0];
  const dir = resolveFixturesDir();
  const poolsSnap = JSON.parse(
    fs.readFileSync(path.join(dir, "xstocks-pools.json"), "utf8")
  ) as {
    pools: Array<{ ticker: string; poolAddress: string; reserveInUsd: number; volume24hUsd: number; priceUsd: number }>;
  };
  const matched = poolsSnap.pools.find(
    (p) => p.poolAddress.toLowerCase() === pool.poolAddress.toLowerCase()
  );

  return {
    poolAddress: pool.poolAddress,
    name: pool.pairLabel,
    baseSymbol: pool.ticker,
    quoteSymbol: pool.quoteSymbol,
    dexId: "raydium-clmm",
    baseTokenPriceUsd: matched?.priceUsd ?? 100.0,
    reserveInUsd: matched?.reserveInUsd ?? pool.snapshotLiquidityUsd,
    volume24hUsd: matched?.volume24hUsd ?? pool.snapshotVolume24hUsd,
    priceChange24hPct: 0,
    source: "fixture",
    fetchedAtIso: "2026-12-08T23:00:00.000Z",
  };
}

export function loadFixtureTrades(poolAddress: string): PoolTrade[] {
  const dir = resolveFixturesDir();
  const raw = JSON.parse(fs.readFileSync(path.join(dir, "nvdax-trades.json"), "utf8")) as RawTradesFixture;
  return raw.trades;
}

export function loadFixtureBasis(poolAddress: string): BasisSnapshot {
  const dir = resolveFixturesDir();
  const pool = findVerifiedPool(poolAddress) ?? VERIFIED_XSTOCKS_POOLS[0];
  if (pool.ticker === "NVDAx") {
    const raw = JSON.parse(fs.readFileSync(path.join(dir, "nvdax-basis.json"), "utf8")) as RawBasisFixture;
    return {
      poolAddress: pool.poolAddress,
      ticker: pool.ticker,
      solanaPoolPriceUsd: raw.solanaPoolPriceUsd,
      globalRefPriceUsd: raw.globalRefPriceUsd,
      basisBps: computeBasisBps(raw.solanaPoolPriceUsd, raw.globalRefPriceUsd),
      regime: classifyMarketRegime(raw.timestampSec),
      timestampSec: raw.timestampSec,
      source: "fixture",
    };
  }
  const meta = loadFixturePoolMetadata(pool.poolAddress);
  const ts = Math.floor(Date.parse(meta.fetchedAtIso) / 1000);
  return {
    poolAddress: pool.poolAddress,
    ticker: pool.ticker,
    solanaPoolPriceUsd: meta.baseTokenPriceUsd,
    globalRefPriceUsd: meta.baseTokenPriceUsd,
    basisBps: 0,
    regime: classifyMarketRegime(ts),
    timestampSec: ts,
    source: "fixture",
  };
}
