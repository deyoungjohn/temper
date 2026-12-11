import type { PoolSearchResult, XStockPoolConfig } from "./types.js";

/**
 * Live-verified Backed/Kraken xStocks Raydium CLMM pools (Dec 8, 2026 snapshot).
 * Ondo tokenized stocks (*on) are intentionally excluded due to near-zero AMM liquidity.
 */
export const VERIFIED_XSTOCKS_POOLS: readonly XStockPoolConfig[] = [
  {
    ticker: "NVDAx",
    pairLabel: "NVDAx / USDC",
    dex: "Raydium CLMM",
    poolAddress: "49iMatQtoyabsYAQc8GafVq6aeBFVDxSRH44oiatyyw6",
    tier: "primary",
    quoteSymbol: "USDC",
    snapshotLiquidityUsd: 2_310_000,
    snapshotVolume24hUsd: 3_130_000,
    globalRefSymbol: "NVDA",
  },
  {
    ticker: "CRCLx",
    pairLabel: "CRCLx / USDC",
    dex: "Raydium CLMM",
    poolAddress: "GYqHjuDzTiw7i52Xv1qohDE6eJr6eSZpsrBVikGZyaFV",
    tier: "primary",
    quoteSymbol: "USDC",
    snapshotLiquidityUsd: 2_400_000,
    snapshotVolume24hUsd: 1_830_000,
    globalRefSymbol: "CRCL",
  },
  {
    ticker: "TSLAx",
    pairLabel: "TSLAx / USDC",
    dex: "Raydium CLMM",
    poolAddress: "8aDaBQkTrS6HVMjyc6EZebgdiaXhLYGriDWKWWp1NpFF",
    tier: "primary",
    quoteSymbol: "USDC",
    snapshotLiquidityUsd: 1_880_000,
    snapshotVolume24hUsd: 1_970_000,
    globalRefSymbol: "TSLA",
  },
  {
    ticker: "QQQx",
    pairLabel: "QQQx / USDC",
    dex: "Raydium CLMM",
    poolAddress: "GMjGLWzvK75LPetrgAmdeXnvxc4fUuQPwJxeQqTDU1aG",
    tier: "primary",
    quoteSymbol: "USDC",
    snapshotLiquidityUsd: 2_300_000,
    snapshotVolume24hUsd: 490_000,
    globalRefSymbol: "QQQ",
  },
  {
    ticker: "SPYx",
    pairLabel: "SPYx / USDC",
    dex: "Raydium CLMM",
    poolAddress: "6truu3rZuiB9rKQg4VYC3Dt3QwV7DgwGqXrYUcrvnDDE",
    tier: "primary",
    quoteSymbol: "USDC",
    snapshotLiquidityUsd: 1_940_000,
    snapshotVolume24hUsd: 344_000,
    globalRefSymbol: "SPY",
  },
  {
    ticker: "METAx",
    pairLabel: "METAx / USDC",
    dex: "Raydium CLMM",
    poolAddress: "3L7KbPVaAQA4UTecaGQYsm6UCq5F3sZM9zAYkxqYt63j",
    tier: "primary",
    quoteSymbol: "USDC",
    snapshotLiquidityUsd: 952_000,
    snapshotVolume24hUsd: 593_000,
    globalRefSymbol: "META",
  },
  {
    ticker: "COINx",
    pairLabel: "COINx / USDC",
    dex: "Raydium CLMM",
    poolAddress: "w7SGmPeXoMCsjvXqgsAmUn56uypyDsjAtsxeVkaiqxa",
    tier: "primary",
    quoteSymbol: "USDC",
    snapshotLiquidityUsd: 789_000,
    snapshotVolume24hUsd: 103_000,
    globalRefSymbol: "COIN",
  },
  {
    ticker: "MSTRx",
    pairLabel: "MSTRx / SOL",
    dex: "Raydium CLMM",
    poolAddress: "2ngTuP7xA581dqX9uJkGRqxmKuehY3k4SDfPebeoRG2J",
    tier: "primary",
    quoteSymbol: "SOL",
    snapshotLiquidityUsd: 742_000,
    snapshotVolume24hUsd: 257_000,
    globalRefSymbol: "MSTR",
  },
  {
    ticker: "AMZNx",
    pairLabel: "AMZNx / USDC",
    dex: "Raydium CLMM",
    poolAddress: "xstocks-amznx-usdc-secondary",
    tier: "secondary",
    quoteSymbol: "USDC",
    snapshotLiquidityUsd: 412_000,
    snapshotVolume24hUsd: 137_000,
    globalRefSymbol: "AMZN",
  },
  {
    ticker: "AAPLx",
    pairLabel: "AAPLx / USDC",
    dex: "Raydium CLMM",
    poolAddress: "xstocks-aaplx-usdc-secondary",
    tier: "secondary",
    quoteSymbol: "USDC",
    snapshotLiquidityUsd: 296_000,
    snapshotVolume24hUsd: 124_000,
    globalRefSymbol: "AAPL",
  },
] as const;

/**
 * Additional top-volume Backed/Kraken xStocks mainnet pools (completing Top 15 xStocks).
 */
export const EXTENDED_XSTOCKS_POOLS: readonly XStockPoolConfig[] = [
  {
    ticker: "SPCXx",
    pairLabel: "SPCXx / USDC",
    dex: "Orca Whirlpool",
    poolAddress: "ASAxmEaTT1HFe3mVC3zbKDE4tuB28W7732XQrEMBM5W2",
    tier: "primary",
    quoteSymbol: "USDC",
    snapshotLiquidityUsd: 141_703,
    snapshotVolume24hUsd: 957_431,
    globalRefSymbol: "SPCX",
    issuer: "xStocks",
  },
  {
    ticker: "GOOGLx",
    pairLabel: "GOOGLx / USDC",
    dex: "Orca Whirlpool",
    poolAddress: "GxgCVoHKS4yWz2DqYML2vgXDLVHCwGSy76MMjbKejnZk",
    tier: "primary",
    quoteSymbol: "USDC",
    snapshotLiquidityUsd: 193_889,
    snapshotVolume24hUsd: 466_912,
    globalRefSymbol: "GOOGL",
    issuer: "xStocks",
  },
  {
    ticker: "GLDx",
    pairLabel: "GLDx / USDC",
    dex: "Orca Whirlpool",
    poolAddress: "5tGLudhm9pHtqbtfymvdarbD59AyMyYimXXwbFfzETV9",
    tier: "primary",
    quoteSymbol: "USDC",
    snapshotLiquidityUsd: 119_748,
    snapshotVolume24hUsd: 294_209,
    globalRefSymbol: "GLD",
    issuer: "xStocks",
  },
  {
    ticker: "MSFTx",
    pairLabel: "MSFTx / USDC",
    dex: "Raydium CLMM",
    poolAddress: "D6bRhQUcR9B7bPbbqgxpE17MjyUjBtr8hHQCcJoHrrv1",
    tier: "primary",
    quoteSymbol: "USDC",
    snapshotLiquidityUsd: 326_419,
    snapshotVolume24hUsd: 244_023,
    globalRefSymbol: "MSFT",
    issuer: "xStocks",
  },
  {
    ticker: "AVGOx",
    pairLabel: "AVGOx / USDC",
    dex: "Raydium CLMM",
    poolAddress: "EkpbWmPzrzFsv2xkJRdvWs61aRuDBVdrJK7WQmctBFnB",
    tier: "primary",
    quoteSymbol: "USDC",
    snapshotLiquidityUsd: 311_768,
    snapshotVolume24hUsd: 87_768,
    globalRefSymbol: "AVGO",
    issuer: "xStocks",
  },
] as const;

/**
 * Live mainnet PreStocks pre-IPO tokenized equity pools on Solana (verified via DexScreener).
 */
export const CURATED_PRESTOCKS_POOLS: readonly XStockPoolConfig[] = [
  {
    ticker: "OPENAI",
    pairLabel: "OPENAI / USDC",
    dex: "Raydium CLMM",
    poolAddress: "7Hvt1uyg9c6N7oUMujfpmenswfM25zmZPLPe2XGFpAct",
    tier: "primary",
    quoteSymbol: "USDC",
    snapshotLiquidityUsd: 344_916,
    snapshotVolume24hUsd: 688_077,
    globalRefSymbol: "OPENAI",
    issuer: "PreStocks",
  },
  {
    ticker: "ANTHROPIC",
    pairLabel: "ANTHROPIC / SOL",
    dex: "Meteora DLMM",
    poolAddress: "EZyszDEx1LZDt7TsSFV8xdPi49sDKC3mdfv2MVMEQLtU",
    tier: "primary",
    quoteSymbol: "SOL",
    snapshotLiquidityUsd: 32_664,
    snapshotVolume24hUsd: 94_106,
    globalRefSymbol: "ANTHROPIC",
    issuer: "PreStocks",
  },
  {
    ticker: "NEURALINK",
    pairLabel: "NEURALINK / USDC",
    dex: "Raydium CLMM",
    poolAddress: "FrXXHbGiDG2v4bVZqtXGGiiJmg1BQUw4CVXpLSXN58WF",
    tier: "primary",
    quoteSymbol: "USDC",
    snapshotLiquidityUsd: 319_128,
    snapshotVolume24hUsd: 11_119,
    globalRefSymbol: "NEURALINK",
    issuer: "PreStocks",
  },
  {
    ticker: "FIGUREAI",
    pairLabel: "FIGUREAI / USDC",
    dex: "Raydium CLMM",
    poolAddress: "7SzMpbFLyJvreNi2b8LB59DiTSTi7pebr4i5o7NoYN1s",
    tier: "primary",
    quoteSymbol: "USDC",
    snapshotLiquidityUsd: 143_584,
    snapshotVolume24hUsd: 7_594,
    globalRefSymbol: "FIGUREAI",
    issuer: "PreStocks",
  },
  {
    ticker: "ANDURIL",
    pairLabel: "ANDURIL / USDC",
    dex: "Raydium CLMM",
    poolAddress: "AAB2XATNJVDspbmFYA82TVWLrjrjBMdgQnJYmbpoUU78",
    tier: "primary",
    quoteSymbol: "USDC",
    snapshotLiquidityUsd: 339_085,
    snapshotVolume24hUsd: 719,
    globalRefSymbol: "ANDURIL",
    issuer: "PreStocks",
  },
  {
    ticker: "KALSHI",
    pairLabel: "KALSHI / USDC",
    dex: "Raydium CLMM",
    poolAddress: "7uQPBmymY1FpDCSGLxS45tuEbkojEpfcjhxAA6jU5ZDc",
    tier: "secondary",
    quoteSymbol: "USDC",
    snapshotLiquidityUsd: 93_305,
    snapshotVolume24hUsd: 57,
    globalRefSymbol: "KALSHI",
    issuer: "PreStocks",
  },
  {
    ticker: "DATABRICKS",
    pairLabel: "DATABRICKS / USDC",
    dex: "Raydium CLMM",
    poolAddress: "4EznQ5xiPQT1UxZf1VGW3YAAypMKRfYJEujkDtRNhi8N",
    tier: "primary",
    quoteSymbol: "USDC",
    snapshotLiquidityUsd: 259_219,
    snapshotVolume24hUsd: 1,
    globalRefSymbol: "DATABRICKS",
    issuer: "PreStocks",
  },
  {
    ticker: "POLYMARKET",
    pairLabel: "POLYMARKET / USDC",
    dex: "Raydium CLMM",
    poolAddress: "5fdWxxkv63NdU7t2CspjyCQrvmMvfe3mQwSgYpHam1Gs",
    tier: "secondary",
    quoteSymbol: "USDC",
    snapshotLiquidityUsd: 111_037,
    snapshotVolume24hUsd: 0,
    globalRefSymbol: "POLYMARKET",
    issuer: "PreStocks",
  },
  {
    ticker: "OURA",
    pairLabel: "OURA / USDC",
    dex: "Raydium CLMM",
    poolAddress: "EXTuNvgUPRc1vcjoTwUWdbtU3U6GiF49zsDuHa8HNL5H",
    tier: "secondary",
    quoteSymbol: "USDC",
    snapshotLiquidityUsd: 56_064,
    snapshotVolume24hUsd: 6,
    globalRefSymbol: "OURA",
    issuer: "PreStocks",
  },
  {
    ticker: "SPACEX",
    pairLabel: "SPACEX / USDC",
    dex: "Meteora DLMM",
    poolAddress: "22PthLk8TYnurtbWKRyECFd99cHHbfsbPNHfeMetzfZg",
    tier: "secondary",
    quoteSymbol: "USDC",
    snapshotLiquidityUsd: 559,
    snapshotVolume24hUsd: 11,
    globalRefSymbol: "SPACEX",
    issuer: "PreStocks",
  },
  {
    ticker: "XAI",
    pairLabel: "XAI / USDC",
    dex: "Meteora DLMM",
    poolAddress: "A5q13xW5nZLLVFm3UScFg6RHJTQKJzSDnW1aRQp47ffB",
    tier: "secondary",
    quoteSymbol: "USDC",
    snapshotLiquidityUsd: 148,
    snapshotVolume24hUsd: 12,
    globalRefSymbol: "XAI",
    issuer: "PreStocks",
  },
] as const;

export const CURATED_EQUITY_POOLS: readonly XStockPoolConfig[] = [
  ...VERIFIED_XSTOCKS_POOLS.map((p) => ({ ...p, issuer: "xStocks" as const })),
  ...EXTENDED_XSTOCKS_POOLS,
  ...CURATED_PRESTOCKS_POOLS,
] as const;

/** Backwards-compatible alias pointing strictly to CURATED_EQUITY_POOLS. */
export const CURATED_MARKETS_UNIVERSE = CURATED_EQUITY_POOLS;

export function findVerifiedPool(addressOrTicker: string): XStockPoolConfig | undefined {
  const normalized = addressOrTicker.trim().toLowerCase();
  return CURATED_EQUITY_POOLS.find(
    (p) => p.poolAddress.toLowerCase() === normalized || p.ticker.toLowerCase() === normalized
  );
}

/**
 * Returns true for Ondo tokenized stock symbols/names (e.g. NVDAon, SPYon, AAPLon)
 * which trade primarily via RFQ rather than AMM OHLCV pools.
 */
export function isOndoToken(symbolOrName: string): boolean {
  const cleaned = symbolOrName.trim();
  if (!cleaned) return false;
  const parts = cleaned.split(/[\s/:-]+/);
  return parts.some((part) => /^[A-Z]{2,6}on$/i.test(part));
}

/**
 * Filters Solana pool search results to exclude Ondo (*on) tokens and dead pools,
 * then sorts by volume24hUsd descending.
 */
export function filterEligibleSolanaPools(
  pools: PoolSearchResult[],
  minLiquidityUsd = 50_000
): PoolSearchResult[] {
  return pools
    .filter((pool) => {
      if (isOndoToken(pool.baseSymbol) || isOndoToken(pool.quoteSymbol) || isOndoToken(pool.name)) {
        return false;
      }
      return pool.reserveInUsd >= minLiquidityUsd;
    })
    .sort((a, b) => (b.volume24hUsd - a.volume24hUsd) || (b.reserveInUsd - a.reserveInUsd));
}
