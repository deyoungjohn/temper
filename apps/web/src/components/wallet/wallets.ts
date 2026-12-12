// Adapted from github.com/deyoungjohn/codkit/packages/ui/src/wallets.ts (Solana entries)

/** A Solana wallet to suggest when not installed: official install page and mobile deep link. */
export interface SolanaWalletSuggestion {
  name: string;
  /** Official download / install page. */
  install: string;
  /** Builds the wallet's "open this page in the in-app browser" link on mobile. */
  openIn?: (pageUrl: string) => string;
}

const enc = encodeURIComponent;
const origin = (pageUrl: string) => new URL(pageUrl).origin;

/**
 * Solana wallets offered when not installed in the browser.
 * Every URL comes from the wallet's own official site or docs.
 */
export const suggestedSolanaWallets: readonly SolanaWalletSuggestion[] = [
  {
    name: "Phantom",
    install: "https://phantom.com/download",
    openIn: (url) => `https://phantom.com/ul/browse/${enc(url)}?ref=${enc(origin(url))}`,
  },
  {
    name: "Solflare",
    install: "https://solflare.com/download",
    openIn: (url) => `https://solflare.com/ul/v1/browse/${enc(url)}?ref=${enc(origin(url))}`,
  },
  {
    name: "Backpack",
    install: "https://backpack.app/download",
    openIn: (url) => `https://backpack.app/ul/v1/browse/${enc(url)}?ref=${enc(origin(url))}`,
  },
];

/** Compare wallet names ignoring the word "wallet" and punctuation. */
export const sameWallet = (a: string, b: string): boolean => {
  const norm = (s: string) =>
    s
      .toLowerCase()
      .replace(/\bwallet\b/g, "")
      .replace(/[^a-z0-9]/g, "");
  return norm(a) === norm(b);
};
