export const SOLANA_BASE58_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
export const SOLANA_SIGNATURE_RE = /^[1-9A-HJ-NP-Za-km-z]{64,96}$/;
export const MAX_PINE_SOURCE_BYTES = 32_768;
export const MAX_POOL_SEARCH_QUERY_LEN = 64;

export function isValidSolanaAddress(value: string): boolean {
  return SOLANA_BASE58_RE.test(value.trim());
}

export function isValidSolanaSignature(value: string): boolean {
  return SOLANA_SIGNATURE_RE.test(value.trim());
}

/**
 * Returns the canonical public HTTPS origin for Solana Actions / Blinks metadata,
 * preventing reverse-proxy internal addresses (e.g. localhost:3040) from leaking.
 */
export function getCanonicalAppOrigin(): string {
  const configured = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (configured && /^https?:\/\/[^/\s]+/i.test(configured)) {
    return configured.replace(/\/+$/, "");
  }
  return "https://temper.incepture.dev";
}
