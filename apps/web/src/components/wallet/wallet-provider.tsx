"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

const BASE58_ALPHABET = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";

export function bytesToBase58(bytes: Uint8Array): string {
  const digits = [0];
  for (let i = 0; i < bytes.length; i++) {
    let carry = bytes[i]!;
    for (let j = 0; j < digits.length; j++) {
      carry += digits[j]! << 8;
      digits[j] = carry % 58;
      carry = (carry / 58) | 0;
    }
    while (carry > 0) {
      digits.push(carry % 58);
      carry = (carry / 58) | 0;
    }
  }
  let leadingZeros = "";
  for (let i = 0; i < bytes.length && bytes[i] === 0; i++) {
    leadingZeros += "1";
  }
  return leadingZeros + digits.reverse().map((d) => BASE58_ALPHABET[d]).join("");
}

export function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

export type SolanaWalletId = "phantom" | "solflare" | "injected";

export interface DetectedSolanaWallet {
  id: SolanaWalletId;
  name: string;
  shortCode: string;
}

interface SolanaInjectedProvider {
  isPhantom?: boolean;
  isSolflare?: boolean;
  isConnected?: boolean;
  publicKey?: { toBase58(): string } | null;
  connect: (opts?: { onlyIfTrusted?: boolean }) => Promise<{ publicKey?: { toBase58(): string } } | void>;
  disconnect?: () => Promise<void>;
  on?: (event: string, listener: (...args: unknown[]) => void) => void;
  off?: (event: string, listener: (...args: unknown[]) => void) => void;
  removeListener?: (event: string, listener: (...args: unknown[]) => void) => void;
  request?: (args: {
    method: string;
    params?: Record<string, unknown>;
  }) => Promise<{ signature?: string } | string>;
}

interface SolanaWindow {
  phantom?: { solana?: SolanaInjectedProvider };
  solana?: SolanaInjectedProvider;
  solflare?: SolanaInjectedProvider;
}

function getAvailableProviders(): Array<{
  id: SolanaWalletId;
  name: string;
  shortCode: string;
  provider: SolanaInjectedProvider;
}> {
  if (typeof window === "undefined") return [];
  const win = window as unknown as SolanaWindow;
  const list: Array<{
    id: SolanaWalletId;
    name: string;
    shortCode: string;
    provider: SolanaInjectedProvider;
  }> = [];

  const phantom = win.phantom?.solana ?? (win.solana?.isPhantom ? win.solana : undefined);
  if (phantom && typeof phantom.connect === "function") {
    list.push({ id: "phantom", name: "Phantom", shortCode: "PH", provider: phantom });
  }

  const solflare = win.solflare ?? (win.solana?.isSolflare ? win.solana : undefined);
  if (solflare && typeof solflare.connect === "function" && solflare !== phantom) {
    list.push({ id: "solflare", name: "Solflare", shortCode: "SF", provider: solflare });
  }

  if (
    win.solana &&
    typeof win.solana.connect === "function" &&
    win.solana !== phantom &&
    win.solana !== solflare
  ) {
    list.push({ id: "injected", name: "Solana Wallet", shortCode: "SL", provider: win.solana });
  }

  return list;
}

export interface SolanaWalletContextValue {
  publicKey: string | null;
  walletId: SolanaWalletId | null;
  walletName: string | null;
  walletShortCode: string | null;
  connected: boolean;
  connecting: boolean;
  detectedWallets: DetectedSolanaWallet[];
  error: string | null;
  clearError: () => void;
  connect: (preferredId?: SolanaWalletId) => Promise<string | null>;
  disconnect: () => Promise<void>;
  signAndSendBase64Transaction: (txBase64: string) => Promise<string | null>;
}

const SolanaWalletContext = createContext<SolanaWalletContextValue | null>(null);

const LAST_WALLET_STORAGE_KEY = "temper_last_solana_wallet";

export function SolanaWalletProvider({ children }: { children: ReactNode }) {
  const [publicKey, setPublicKey] = useState<string | null>(null);
  const [walletId, setWalletId] = useState<SolanaWalletId | null>(null);
  const [walletName, setWalletName] = useState<string | null>(null);
  const [walletShortCode, setWalletShortCode] = useState<string | null>(null);
  const [connecting, setConnecting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [detectedWallets, setDetectedWallets] = useState<DetectedSolanaWallet[]>([]);
  const [activeProvider, setActiveProvider] = useState<SolanaInjectedProvider | null>(null);

  const clearError = useCallback(() => setError(null), []);

  // Detect injected wallets on mount & attempt silent trusted reconnect
  useEffect(() => {
    const syncWallets = () => {
      const providers = getAvailableProviders();
      setDetectedWallets(
        providers.map(({ id, name, shortCode }) => ({ id, name, shortCode }))
      );
      return providers;
    };

    const providers = syncWallets();
    const timer = window.setTimeout(syncWallets, 600);

    const savedId =
      typeof window !== "undefined"
        ? (window.localStorage.getItem(LAST_WALLET_STORAGE_KEY) as SolanaWalletId | null)
        : null;

    if (savedId && providers.length > 0) {
      const match = providers.find((p) => p.id === savedId) ?? providers[0];
      if (match) {
        match.provider
          .connect({ onlyIfTrusted: true })
          .then((res) => {
            const pk =
              (res && "publicKey" in res ? res.publicKey?.toBase58() : undefined) ??
              match.provider.publicKey?.toBase58() ??
              null;
            if (pk) {
              setPublicKey(pk);
              setWalletId(match.id);
              setWalletName(match.name);
              setWalletShortCode(match.shortCode);
              setActiveProvider(match.provider);
            }
          })
          .catch(() => {
            // Silent auto-reconnect ignored if user has not pre-authorized
          });
      }
    }

    return () => {
      window.clearTimeout(timer);
    };
  }, []);

  // Subscribe to accountChanged & disconnect events from the active wallet provider
  useEffect(() => {
    if (!activeProvider || typeof activeProvider.on !== "function") return;

    const handleAccountChanged = (nextKey: unknown) => {
      if (
        nextKey &&
        typeof nextKey === "object" &&
        "toBase58" in nextKey &&
        typeof (nextKey as { toBase58?: unknown }).toBase58 === "function"
      ) {
        setPublicKey((nextKey as { toBase58(): string }).toBase58());
      } else {
        setPublicKey(null);
        setWalletId(null);
        setWalletName(null);
        setWalletShortCode(null);
        setActiveProvider(null);
      }
    };

    const handleDisconnect = () => {
      setPublicKey(null);
      setWalletId(null);
      setWalletName(null);
      setWalletShortCode(null);
      setActiveProvider(null);
    };

    activeProvider.on("accountChanged", handleAccountChanged);
    activeProvider.on("disconnect", handleDisconnect);

    return () => {
      activeProvider.off?.("accountChanged", handleAccountChanged);
      activeProvider.off?.("disconnect", handleDisconnect);
      activeProvider.removeListener?.("accountChanged", handleAccountChanged);
      activeProvider.removeListener?.("disconnect", handleDisconnect);
    };
  }, [activeProvider]);

  const connect = useCallback(async (preferredId?: SolanaWalletId): Promise<string | null> => {
    setError(null);
    const providers = getAvailableProviders();
    setDetectedWallets(
      providers.map(({ id, name, shortCode }) => ({ id, name, shortCode }))
    );

    if (providers.length === 0) {
      setError(
        "No Solana browser wallet detected. Install Phantom or Solflare to connect."
      );
      return null;
    }

    const chosen =
      (preferredId ? providers.find((p) => p.id === preferredId) : undefined) ??
      providers[0]!;

    setConnecting(true);
    try {
      const res = await chosen.provider.connect();
      const pk =
        (res && "publicKey" in res ? res.publicKey?.toBase58() : undefined) ??
        chosen.provider.publicKey?.toBase58() ??
        null;

      if (!pk) {
        setError("Wallet did not return a Solana public key. Please try again.");
        return null;
      }

      setPublicKey(pk);
      setWalletId(chosen.id);
      setWalletName(chosen.name);
      setWalletShortCode(chosen.shortCode);
      setActiveProvider(chosen.provider);
      try {
        window.localStorage.setItem(LAST_WALLET_STORAGE_KEY, chosen.id);
      } catch {
        // Ignore storage quota / private mode issues
      }
      return pk;
    } catch {
      setError("Wallet connection was canceled.");
      return null;
    } finally {
      setConnecting(false);
    }
  }, []);

  const disconnect = useCallback(async () => {
    setError(null);
    try {
      await activeProvider?.disconnect?.();
    } catch {
      // Clear local state regardless of extension error
    }
    setPublicKey(null);
    setWalletId(null);
    setWalletName(null);
    setWalletShortCode(null);
    setActiveProvider(null);
    try {
      window.localStorage.removeItem(LAST_WALLET_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
  }, [activeProvider]);

  const signAndSendBase64Transaction = useCallback(
    async (txBase64: string): Promise<string | null> => {
      setError(null);
      let provider = activeProvider;
      if (!provider) {
        const providers = getAvailableProviders();
        provider = providers[0]?.provider ?? null;
      }
      if (!provider || typeof provider.request !== "function") {
        setError("Connected wallet does not support Solana transaction signing.");
        return null;
      }

      const base58Message = bytesToBase58(base64ToBytes(txBase64));
      const sent = await provider.request({
        method: "signAndSendTransaction",
        params: { message: base58Message },
      });
      const sig =
        typeof sent === "string"
          ? sent
          : typeof sent?.signature === "string"
          ? sent.signature
          : null;
      return sig;
    },
    [activeProvider]
  );

  const value = useMemo<SolanaWalletContextValue>(
    () => ({
      publicKey,
      walletId,
      walletName,
      walletShortCode,
      connected: Boolean(publicKey),
      connecting,
      detectedWallets,
      error,
      clearError,
      connect,
      disconnect,
      signAndSendBase64Transaction,
    }),
    [
      publicKey,
      walletId,
      walletName,
      walletShortCode,
      connecting,
      detectedWallets,
      error,
      clearError,
      connect,
      disconnect,
      signAndSendBase64Transaction,
    ]
  );

  return (
    <SolanaWalletContext.Provider value={value}>
      {children}
    </SolanaWalletContext.Provider>
  );
}

export function useSolanaWallet(): SolanaWalletContextValue {
  const ctx = useContext(SolanaWalletContext);
  if (!ctx) {
    throw new Error("useSolanaWallet must be used inside SolanaWalletProvider");
  }
  return ctx;
}

export function shortenSolanaAddress(address: string, head = 4, tail = 4): string {
  if (address.length <= head + tail + 2) return address;
  return `${address.slice(0, head)}…${address.slice(-tail)}`;
}
