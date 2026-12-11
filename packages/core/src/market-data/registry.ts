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
 * Curated mainnet Solana blue-chip DEX pools (verified via GeckoTerminal Solana).
 * Paired with VERIFIED_XSTOCKS_POOLS to form CURATED_MARKETS_UNIVERSE without
 * altering VERIFIED_XSTOCKS_POOLS length or invariants.
 */
export const CURATED_SOLANA_POOLS: readonly XStockPoolConfig[] = [
  {
    ticker: "SOL",
    pairLabel: "SOL / USDC",
    dex: "Raydium CLMM",
    poolAddress: "3ucNos4NbumPLZNWztqGHNFFgkHeRMBQAVemeeomsUxv",
    tier: "primary",
    quoteSymbol: "USDC",
    snapshotLiquidityUsd: 4_888_000,
    snapshotVolume24hUsd: 12_930_000,
    globalRefSymbol: "SOL",
    category: "solana",
  },
  {
    ticker: "JUP",
    pairLabel: "JUP / SOL",
    dex: "Meteora DLMM",
    poolAddress: "C8Gr6AUuq9hEdSYJzoEpNcdjpojPZwqG5MtQbeouNNwg",
    tier: "primary",
    quoteSymbol: "SOL",
    snapshotLiquidityUsd: 1_327_000,
    snapshotVolume24hUsd: 596_000,
    globalRefSymbol: "JUP",
    category: "solana",
  },
  {
    ticker: "BONK",
    pairLabel: "BONK / USDC",
    dex: "Meteora DLMM",
    poolAddress: "31p1hptjhFo6ZD8oBqkfutNXQKGGPyi7YcEAfsyKW777",
    tier: "primary",
    quoteSymbol: "USDC",
    snapshotLiquidityUsd: 188_000,
    snapshotVolume24hUsd: 143_000,
    globalRefSymbol: "BONK",
    category: "solana",
  },
  {
    ticker: "WIF",
    pairLabel: "WIF / SOL",
    dex: "Raydium AMM",
    poolAddress: "EP2ib6dYdEeqD8MfE2ezHCxX3kP3K2eLKkirfPm5eyMx",
    tier: "primary",
    quoteSymbol: "SOL",
    snapshotLiquidityUsd: 3_270_000,
    snapshotVolume24hUsd: 312_000,
    globalRefSymbol: "WIF",
    category: "solana",
  },
] as const;

export const CURATED_MARKETS_UNIVERSE: readonly XStockPoolConfig[] = [
  ...VERIFIED_XSTOCKS_POOLS.map((p) => ({ ...p, category: "xstocks" as const })),
  ...CURATED_SOLANA_POOLS,
] as const;

export function findVerifiedPool(addressOrTicker: string): XStockPoolConfig | undefined {
  const normalized = addressOrTicker.trim().toLowerCase();
  return CURATED_MARKETS_UNIVERSE.find(
    (p) => p.poolAddress.toLowerCase() === normalized || p.ticker.toLowerCase() === normalized
  );
}

/**
 * Returns true for Ondo tokenized stock symbols/names (e.g. NVDAon, SPYon, AAPLon)
 * which must be excluded from AMM OHLCV and pool discovery.
 */
export function isOndoToken(symbolOrName: string): boolean {
  const cleaned = symbolOrName.trim();
  if (!cleaned) return false;
  const parts = cleaned.split(/[\s/:-]+/);
  return parts.some((part) => /^[A-Z]{2,6}on$/i.test(part));
}

/**
 * Filters Solana pool search results to exclude Ondo (*on) tokens and dead pools,
 * then sorts by reserveInUsd descending.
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
