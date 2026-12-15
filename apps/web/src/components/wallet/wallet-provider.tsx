"use client";

// Solana Wallet Standard discovery & session state adapted from github.com/deyoungjohn/codkit/packages/wallet/src/solana.ts
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { SolanaWalletSheet } from "@/components/wallet/wallet-connect-sheet";
import { sameWallet } from "@/components/wallet/wallets";

const BASE58_ALPHABET =
  "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";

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

function bytesToBase64(bytes: Uint8Array): string {
  let bin = "";
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]!);
  }
  return btoa(bin);
}

/* --------------------------------------------------------------------------
 * Minimal W3C Wallet Standard + Solana Wallet Standard interfaces
 * -------------------------------------------------------------------------- */
interface StandardWalletAccount {
  address: string;
  publicKey: Uint8Array;
  chains: readonly string[];
  features: readonly string[];
}

interface StandardConnectFeature {
  connect: (input?: { silent?: boolean }) => Promise<{
    accounts: readonly StandardWalletAccount[];
  }>;
}

interface StandardDisconnectFeature {
  disconnect: () => Promise<void>;
}

interface StandardEventsFeature {
  on: (
    event: "change",
    listener: (properties: { accounts?: readonly StandardWalletAccount[] }) => void
  ) => () => void;
}

interface SolanaSignAndSendTransactionFeature {
  signAndSendTransaction: (
    ...inputs: ReadonlyArray<{
      account: StandardWalletAccount;
      transaction: Uint8Array;
      chain?: `${string}:${string}`;
      options?: { preflightCommitment?: "processed" | "confirmed" | "finalized" };
    }>
  ) => Promise<ReadonlyArray<{ signature: Uint8Array }>>;
}

interface SolanaSignMessageFeature {
  signMessage: (
    ...inputs: ReadonlyArray<{
      account: StandardWalletAccount;
      message: Uint8Array;
    }>
  ) => Promise<ReadonlyArray<{ signature: Uint8Array }>>;
}

interface StandardWallet {
  readonly version: string;
  readonly name: string;
  readonly icon?: string;
  readonly chains: readonly string[];
  readonly accounts: readonly StandardWalletAccount[];
  readonly features: {
    "standard:connect"?: StandardConnectFeature;
    "standard:disconnect"?: StandardDisconnectFeature;
    "standard:events"?: StandardEventsFeature;
    "solana:signAndSendTransaction"?: SolanaSignAndSendTransactionFeature;
    "solana:signMessage"?: SolanaSignMessageFeature;
  };
}

interface LegacySolanaProvider {
  isPhantom?: boolean;
  isSolflare?: boolean;
  isBackpack?: boolean;
  publicKey?: { toBase58(): string } | null;
  connect: (opts?: { onlyIfTrusted?: boolean }) => Promise<{
    publicKey?: { toBase58(): string };
  } | void>;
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
  phantom?: { solana?: LegacySolanaProvider };
  solflare?: LegacySolanaProvider;
  backpack?: { solana?: LegacySolanaProvider };
  solana?: LegacySolanaProvider;
}

type RegisteredWalletEntry =
  | {
      kind: "standard";
      id: string;
      name: string;
      icon?: string;
      shortCode: string;
      wallet: StandardWallet;
    }
  | {
      kind: "legacy";
      id: string;
      name: string;
      icon?: string;
      shortCode: string;
      provider: LegacySolanaProvider;
    };

export interface DetectedSolanaWallet {
  id: string;
  name: string;
  icon?: string;
  shortCode: string;
}

function makeShortCode(name: string): string {
  const letters = name.replace(/[^A-Za-z]/g, "").toUpperCase();
  return (letters.slice(0, 2) || "SL").padEnd(2, "L");
}

function isSolanaStandardWallet(w: unknown): w is StandardWallet {
  if (!w || typeof w !== "object") return false;
  const candidate = w as Partial<StandardWallet>;
  return (
    typeof candidate.name === "string" &&
    Array.isArray(candidate.chains) &&
    candidate.chains.some((c) => typeof c === "string" && c.startsWith("solana:")) &&
    Boolean(candidate.features && "standard:connect" in candidate.features)
  );
}

function getLegacyEntries(existingNames: string[]): RegisteredWalletEntry[] {
  if (typeof window === "undefined") return [];
  const win = window as unknown as SolanaWindow;
  const out: RegisteredWalletEntry[] = [];

  const pushIfNew = (name: string, provider: LegacySolanaProvider | undefined) => {
    if (!provider || typeof provider.connect !== "function") return;
    if (existingNames.some((n) => sameWallet(n, name))) return;
    if (out.some((e) => sameWallet(e.name, name))) return;
    out.push({
      kind: "legacy",
      id: name,
      name,
      shortCode: makeShortCode(name),
      provider,
    });
  };

  const phantom = win.phantom?.solana ?? (win.solana?.isPhantom ? win.solana : undefined);
  pushIfNew("Phantom", phantom);

  const solflare = win.solflare ?? (win.solana?.isSolflare ? win.solana : undefined);
  if (solflare !== phantom) pushIfNew("Solflare", solflare);

  const backpack = win.backpack?.solana ?? (win.solana?.isBackpack ? win.solana : undefined);
  if (backpack !== phantom && backpack !== solflare) pushIfNew("Backpack", backpack);

  if (
    win.solana &&
    win.solana !== phantom &&
    win.solana !== solflare &&
    win.solana !== backpack
  ) {
    pushIfNew("Solana Wallet", win.solana);
  }

  return out;
}

function mapWalletErrorMessage(err: unknown, walletName: string, action: string): string {
  const rec =
    err && typeof err === "object"
      ? (err as { code?: unknown; message?: unknown; cause?: { code?: unknown; message?: unknown } })
      : null;
  const code = typeof rec?.code === "number" ? rec.code : typeof rec?.cause?.code === "number" ? rec.cause.code : undefined;
  const raw =
    typeof rec?.message === "string"
      ? rec.message
      : typeof rec?.cause?.message === "string"
      ? rec.cause.message
      : "";

  if (code === 4001 || /reject|denied|declin|cancel/i.test(raw)) {
    return `You rejected the request in ${walletName}.`;
  }
  if (code === -32002) {
    return `${walletName} already has a request open. Check your wallet extension.`;
  }
  if (code === 4200 || code === -32601 || code === 4902) {
    return `${walletName} does not support ${action}.`;
  }
  return `${walletName} could not ${action}. Please try again.`;
}

export interface SolanaWalletContextValue {
  publicKey: string | null;
  walletId: string | null;
  walletName: string | null;
  walletIcon: string | null;
  walletShortCode: string | null;
  connected: boolean;
  connecting: boolean;
  sheetOpen: boolean;
  detectedWallets: DetectedSolanaWallet[];
  lastDisconnectWallet: string | null;
  error: string | null;
  clearError: () => void;
  openWalletSheet: () => void;
  closeWalletSheet: () => void;
  connect: (preferredId?: string) => Promise<string | null>;
  disconnect: () => Promise<void>;
  sessionWallet: string | null;
  signMessage: (message: string) => Promise<Uint8Array | null>;
  ensureAuthenticatedSession: () => Promise<boolean>;
  signAndSendBase64Transaction: (txBase64: string) => Promise<string | null>;
}

const SolanaWalletContext = createContext<SolanaWalletContextValue | null>(null);

const LAST_WALLET_STORAGE_KEY = "temper_last_solana_wallet";

export function SolanaWalletProvider({ children }: { children: ReactNode }) {
  const [publicKey, setPublicKey] = useState<string | null>(null);
  const [walletId, setWalletId] = useState<string | null>(null);
  const [walletName, setWalletName] = useState<string | null>(null);
  const [walletIcon, setWalletIcon] = useState<string | null>(null);
  const [walletShortCode, setWalletShortCode] = useState<string | null>(null);
  const [connecting, setConnecting] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastDisconnectWallet, setLastDisconnectWallet] = useState<string | null>(null);
  const [detectedWallets, setDetectedWallets] = useState<DetectedSolanaWallet[]>([]);
  const [sessionWallet, setSessionWallet] = useState<string | null>(null);

  const standardWalletsRef = useRef<StandardWallet[]>([]);
  const entriesRef = useRef<RegisteredWalletEntry[]>([]);
  const activeEntryRef = useRef<RegisteredWalletEntry | null>(null);
  const activeAccountRef = useRef<StandardWalletAccount | null>(null);
  const offEventsRef = useRef<(() => void) | null>(null);
  const autoConnectTriedRef = useRef(false);

  const clearError = useCallback(() => setError(null), []);
  const openWalletSheet = useCallback(() => {
    setError(null);
    setSheetOpen(true);
  }, []);
  const closeWalletSheet = useCallback(() => setSheetOpen(false), []);

  const clearSession = useCallback(() => {
    offEventsRef.current?.();
    offEventsRef.current = null;
    activeEntryRef.current = null;
    activeAccountRef.current = null;
    setPublicKey(null);
    setWalletId(null);
    setWalletName(null);
    setWalletIcon(null);
    setWalletShortCode(null);
  }, []);

  const attachStandard = useCallback(
    (entry: Extract<RegisteredWalletEntry, { kind: "standard" }>, accounts: readonly StandardWalletAccount[]) => {
      const account =
        accounts.find((a) => a.chains.some((c) => c.startsWith("solana:"))) ??
        accounts[0];
      if (!account) return null;

      offEventsRef.current?.();
      const eventsFeature = entry.wallet.features["standard:events"];
      if (eventsFeature) {
        offEventsRef.current = eventsFeature.on("change", ({ accounts: next }) => {
          if (!next) return;
          if (next.length === 0) {
            clearSession();
          } else if (activeEntryRef.current?.id === entry.id) {
            const nextAcct =
              next.find((a) => a.chains.some((c) => c.startsWith("solana:"))) ??
              next[0]!;
            activeAccountRef.current = nextAcct;
            setPublicKey(nextAcct.address);
          }
        });
      }

      activeEntryRef.current = entry;
      activeAccountRef.current = account;
      setPublicKey(account.address);
      setWalletId(entry.id);
      setWalletName(entry.name);
      setWalletIcon(entry.icon ?? null);
      setWalletShortCode(entry.shortCode);
      setLastDisconnectWallet(null);
      return account.address;
    },
    [clearSession]
  );

  const attachLegacy = useCallback(
    (entry: Extract<RegisteredWalletEntry, { kind: "legacy" }>, pk: string) => {
      offEventsRef.current?.();
      const provider = entry.provider;
      if (typeof provider.on === "function") {
        const handleAccountChanged = (nextKey: unknown) => {
          if (
            nextKey &&
            typeof nextKey === "object" &&
            "toBase58" in nextKey &&
            typeof (nextKey as { toBase58?: unknown }).toBase58 === "function"
          ) {
            setPublicKey((nextKey as { toBase58(): string }).toBase58());
          } else {
            clearSession();
          }
        };
        const handleDisconnect = () => clearSession();
        provider.on("accountChanged", handleAccountChanged);
        provider.on("disconnect", handleDisconnect);
        offEventsRef.current = () => {
          provider.off?.("accountChanged", handleAccountChanged);
          provider.off?.("disconnect", handleDisconnect);
          provider.removeListener?.("accountChanged", handleAccountChanged);
          provider.removeListener?.("disconnect", handleDisconnect);
        };
      }

      activeEntryRef.current = entry;
      activeAccountRef.current = null;
      setPublicKey(pk);
      setWalletId(entry.id);
      setWalletName(entry.name);
      setWalletIcon(entry.icon ?? null);
      setWalletShortCode(entry.shortCode);
      setLastDisconnectWallet(null);
      return pk;
    },
    [clearSession]
  );

  const syncEntries = useCallback(() => {
    const standardEntries: RegisteredWalletEntry[] = standardWalletsRef.current.map(
      (w) => ({
        kind: "standard",
        id: w.name,
        name: w.name,
        icon: w.icon,
        shortCode: makeShortCode(w.name),
        wallet: w,
      })
    );
    const legacyEntries = getLegacyEntries(standardEntries.map((e) => e.name));
    const merged = [...standardEntries, ...legacyEntries];
    entriesRef.current = merged;
    setDetectedWallets(
      merged.map(({ id, name, icon, shortCode }) => ({
        id,
        name,
        icon,
        shortCode,
      }))
    );
    return merged;
  }, []);

  // Discover Solana Wallet Standard extensions + legacy injected providers, and attempt silent reconnect
  useEffect(() => {
    if (typeof window === "undefined") return;

    const trySilentReconnect = (entries: RegisteredWalletEntry[]) => {
      if (autoConnectTriedRef.current || activeEntryRef.current) return;
      let savedName: string | null = null;
      try {
        savedName = window.localStorage.getItem(LAST_WALLET_STORAGE_KEY);
      } catch {
        return;
      }
      if (!savedName) return;
      const match = entries.find(
        (e) => e.id === savedName || sameWallet(e.name, savedName!)
      );
      if (!match) return;
      autoConnectTriedRef.current = true;

      if (match.kind === "standard") {
        const connectFeature = match.wallet.features["standard:connect"];
        connectFeature
          ?.connect({ silent: true })
          .then(({ accounts }) => {
            if (accounts.length > 0) attachStandard(match, accounts);
          })
          .catch(() => {
            // Silent reconnect ignored when user has not pre-authorized
          });
      } else {
        match.provider
          .connect({ onlyIfTrusted: true })
          .then((res) => {
            const pk =
              (res && "publicKey" in res ? res.publicKey?.toBase58() : undefined) ??
              match.provider.publicKey?.toBase58() ??
              null;
            if (pk) attachLegacy(match, pk);
          })
          .catch(() => {
            // Silent reconnect ignored
          });
      }
    };

    const register = (...wallets: readonly unknown[]) => {
      let changed = false;
      for (const candidate of wallets) {
        if (!isSolanaStandardWallet(candidate)) continue;
        if (!standardWalletsRef.current.some((w) => w.name === candidate.name)) {
          standardWalletsRef.current = [...standardWalletsRef.current, candidate];
          changed = true;
        }
      }
      if (changed) {
        const next = syncEntries();
        trySilentReconnect(next);
      }
      return () => {
        standardWalletsRef.current = standardWalletsRef.current.filter(
          (w) => !wallets.includes(w)
        );
        syncEntries();
      };
    };

    const onRegisterWallet = (event: Event) => {
      const detail = (event as CustomEvent<(api: { register: typeof register }) => void>)
        .detail;
      if (typeof detail === "function") {
        detail({ register });
      }
    };

    window.addEventListener("wallet-standard:register-wallet", onRegisterWallet);
    try {
      window.dispatchEvent(
        new CustomEvent("wallet-standard:app-ready", {
          detail: { register },
        })
      );
    } catch {
      // Ignore environments restricting CustomEvent dispatch
    }

    const initial = syncEntries();
    trySilentReconnect(initial);

    const timer = window.setTimeout(() => {
      const refreshed = syncEntries();
      trySilentReconnect(refreshed);
    }, 500);

    return () => {
      window.removeEventListener("wallet-standard:register-wallet", onRegisterWallet);
      window.clearTimeout(timer);
      offEventsRef.current?.();
    };
  }, [attachLegacy, attachStandard, syncEntries]);

  const connect = useCallback(
    async (preferredId?: string): Promise<string | null> => {
      setError(null);
      const entries = syncEntries();

      if (entries.length === 0) {
        setError(
          "No Solana wallet found in this browser. Install Phantom, Solflare, or Backpack, then reload."
        );
        return null;
      }

      const chosen =
        (preferredId
          ? entries.find(
              (e) => e.id === preferredId || sameWallet(e.name, preferredId)
            )
          : undefined) ?? entries[0]!;

      setConnecting(true);
      try {
        let pk: string | null = null;
        if (chosen.kind === "standard") {
          const connectFeature = chosen.wallet.features["standard:connect"];
          if (!connectFeature) {
            setError(`${chosen.name} does not support connecting.`);
            return null;
          }
          const { accounts } = await connectFeature.connect();
          pk = attachStandard(chosen, accounts);
        } else {
          const res = await chosen.provider.connect();
          const addr =
            (res && "publicKey" in res ? res.publicKey?.toBase58() : undefined) ??
            chosen.provider.publicKey?.toBase58() ??
            null;
          if (addr) pk = attachLegacy(chosen, addr);
        }

        if (!pk) {
          setError(`${chosen.name} did not return a Solana account. Please try again.`);
          return null;
        }

        try {
          window.localStorage.setItem(LAST_WALLET_STORAGE_KEY, chosen.id);
        } catch {
          // Ignore storage quota / private mode errors
        }
        return pk;
      } catch (err) {
        setError(mapWalletErrorMessage(err, chosen.name, "connect"));
        return null;
      } finally {
        setConnecting(false);
      }
    },
    [attachLegacy, attachStandard, syncEntries]
  );

  const disconnect = useCallback(async () => {
    setError(null);
    const prev = activeEntryRef.current;
    clearSession();
    try {
      window.localStorage.removeItem(LAST_WALLET_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
    if (prev) {
      let revoked = false;
      try {
        if (prev.kind === "standard") {
          const f = prev.wallet.features["standard:disconnect"];
          if (f) {
            await f.disconnect();
            revoked = true;
          }
        } else if (typeof prev.provider.disconnect === "function") {
          await prev.provider.disconnect();
          revoked = true;
        }
      } catch {
        // Clear local state regardless of extension error
      }
      setLastDisconnectWallet(revoked ? null : prev.name);
    }
    setSessionWallet(null);
    void fetch("/api/auth/session", { method: "DELETE" }).catch(() => {});
  }, [clearSession]);

  // Immediately invalidate server session cookie if the user switches accounts inside their wallet extension
  useEffect(() => {
    if (publicKey && sessionWallet && publicKey !== sessionWallet) {
      setSessionWallet(null);
      void fetch("/api/auth/session", { method: "DELETE" }).catch(() => {});
    }
  }, [publicKey, sessionWallet]);

  useEffect(() => {
    let active = true;
    fetch("/api/auth/session")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { authenticated?: boolean; wallet?: string | null } | null) => {
        if (active && data?.authenticated && data.wallet) {
          setSessionWallet(data.wallet);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const signMessage = useCallback(async (message: string): Promise<Uint8Array | null> => {
    setError(null);
    const entry = activeEntryRef.current;
    if (!entry) {
      setError("Connect a Solana wallet first to verify ownership.");
      return null;
    }

    const msgBytes = new TextEncoder().encode(message);

    try {
      if (entry.kind === "standard") {
        const account = activeAccountRef.current;
        const signFeature = entry.wallet.features["solana:signMessage"];
        if (!account || !signFeature) {
          setError(`${entry.name} does not support message signing.`);
          return null;
        }
        const [out] = await signFeature.signMessage({ account, message: msgBytes });
        return out?.signature ? new Uint8Array(out.signature) : null;
      }

      const legacyProvider = entry.provider as {
        signMessage?: (msg: Uint8Array, display?: string) => Promise<{ signature: Uint8Array } | Uint8Array>;
      };
      if (typeof legacyProvider.signMessage === "function") {
        const res = await legacyProvider.signMessage(msgBytes, "utf8");
        if (res instanceof Uint8Array) return res;
        if (res && "signature" in res && res.signature instanceof Uint8Array) {
          return res.signature;
        }
      }
      setError(`${entry.name} does not support message signing.`);
      return null;
    } catch (err) {
      setError(mapWalletErrorMessage(err, entry.name, "sign the verification message"));
      return null;
    }
  }, []);

  const ensureAuthenticatedSession = useCallback(async (): Promise<boolean> => {
    if (!publicKey) {
      setSheetOpen(true);
      return false;
    }
    if (sessionWallet === publicKey) {
      return true;
    }
    try {
      const nonceRes = await fetch("/api/auth/nonce", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ wallet: publicKey }),
      });
      if (!nonceRes.ok) return false;
      const { nonce, message } = (await nonceRes.json()) as { nonce: string; message: string };
      const sigBytes = await signMessage(message);
      if (!sigBytes) return false;
      const verifyRes = await fetch("/api/auth/verify", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          wallet: publicKey,
          nonce,
          signatureBase64: bytesToBase64(sigBytes),
        }),
      });
      if (!verifyRes.ok) return false;
      setSessionWallet(publicKey);
      return true;
    } catch {
      return false;
    }
  }, [publicKey, sessionWallet, signMessage]);

  const signAndSendBase64Transaction = useCallback(
    async (txBase64: string): Promise<string | null> => {
      setError(null);
      const entry = activeEntryRef.current;
      if (!entry) {
        setError("Connect a Solana wallet first to sign transactions.");
        return null;
      }

      const wire = base64ToBytes(txBase64);

      try {
        if (entry.kind === "standard") {
          const account = activeAccountRef.current;
          const sendFeature = entry.wallet.features["solana:signAndSendTransaction"];
          if (!account || !sendFeature) {
            setError(`${entry.name} does not support signing Solana transactions.`);
            return null;
          }
          const [out] = await sendFeature.signAndSendTransaction({
            account,
            chain: "solana:mainnet",
            transaction: wire,
            options: { preflightCommitment: "confirmed" },
          });
          return out?.signature ? bytesToBase58(out.signature) : null;
        }

        if (typeof entry.provider.request !== "function") {
          setError(`${entry.name} does not support signing Solana transactions.`);
          return null;
        }
        const sent = await entry.provider.request({
          method: "signAndSendTransaction",
          params: { message: bytesToBase58(wire) },
        });
        return typeof sent === "string"
          ? sent
          : typeof sent?.signature === "string"
          ? sent.signature
          : null;
      } catch (err) {
        setError(mapWalletErrorMessage(err, entry.name, "send the transaction"));
        return null;
      }
    },
    []
  );

  const value = useMemo<SolanaWalletContextValue>(
    () => ({
      publicKey,
      walletId,
      walletName,
      walletIcon,
      walletShortCode,
      connected: Boolean(publicKey),
      connecting,
      sheetOpen,
      detectedWallets,
      lastDisconnectWallet,
      error,
      clearError,
      openWalletSheet,
      closeWalletSheet,
      connect,
      disconnect,
      sessionWallet,
      signMessage,
      ensureAuthenticatedSession,
      signAndSendBase64Transaction,
    }),
    [
      publicKey,
      walletId,
      walletName,
      walletIcon,
      walletShortCode,
      connecting,
      sheetOpen,
      detectedWallets,
      lastDisconnectWallet,
      error,
      clearError,
      openWalletSheet,
      closeWalletSheet,
      connect,
      disconnect,
      sessionWallet,
      signMessage,
      ensureAuthenticatedSession,
      signAndSendBase64Transaction,
    ]
  );

  return (
    <SolanaWalletContext.Provider value={value}>
      {children}
      <SolanaWalletSheet open={sheetOpen} onClose={closeWalletSheet} />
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
