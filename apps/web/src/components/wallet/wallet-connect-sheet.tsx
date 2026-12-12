"use client";

// Adapted from github.com/deyoungjohn/codkit/packages/ui/src/ConnectButton.tsx
import { type MouseEvent, useEffect, useId, useRef, useState } from "react";
import { ArrowUpRight, Check, Copy, ExternalLink, X } from "lucide-react";
import { playTabTick } from "@/lib/sound";
import {
  shortenSolanaAddress,
  useSolanaWallet,
} from "@/components/wallet/wallet-provider";
import {
  sameWallet,
  suggestedSolanaWallets,
  type SolanaWalletSuggestion,
} from "@/components/wallet/wallets";

/** Fallback for browsers without `closedby`: a click whose target is the dialog itself outside its box hit the backdrop. */
function lightDismiss(e: MouseEvent<HTMLDialogElement>) {
  const dialog = e.currentTarget;
  if ("closedBy" in dialog || e.target !== dialog) return;
  const r = dialog.getBoundingClientRect();
  if (
    e.clientY < r.top ||
    e.clientY > r.bottom ||
    e.clientX < r.left ||
    e.clientX > r.right
  ) {
    dialog.close();
  }
}

/** Phones and tablets have no wallet extensions; wallets open the dapp in their own app instead. Client-only. */
function useMobile(): boolean {
  const [mobile, setMobile] = useState(false);
  useEffect(() => {
    const ua = navigator.userAgent;
    setMobile(
      /Android|iPhone|iPad|iPod|Mobile/i.test(ua) ||
        (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)
    );
  }, []);
  return mobile;
}

export interface SolanaWalletSheetProps {
  open: boolean;
  onClose: () => void;
  suggestions?: readonly SolanaWalletSuggestion[];
  suggestBelow?: number;
}

export function SolanaWalletSheet({
  open,
  onClose,
  suggestions = suggestedSolanaWallets,
  suggestBelow = 3,
}: SolanaWalletSheetProps) {
  const {
    publicKey,
    walletName,
    walletIcon,
    connected,
    detectedWallets,
    lastDisconnectWallet,
    error,
    clearError,
    connect,
    disconnect,
  } = useSolanaWallet();

  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const mobile = useMobile();
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      clearError();
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open, clearError]);

  const showSuggestions = detectedWallets.length < suggestBelow;
  const missing = showSuggestions
    ? suggestions.filter(
        (s) => !detectedWallets.some((w) => sameWallet(w.name, s.name))
      )
    : [];

  const handlePick = async (id: string) => {
    playTabTick();
    setPendingId(id);
    clearError();
    try {
      const pk = await connect(id);
      if (pk) {
        onClose();
      }
    } finally {
      setPendingId(null);
    }
  };

  const handleCopy = async () => {
    if (!publicKey) return;
    try {
      await navigator.clipboard.writeText(publicKey);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  const handleDisconnect = async () => {
    playTabTick();
    await disconnect();
  };

  return (
    <dialog
      ref={dialogRef}
      className="ck-dialog"
      aria-labelledby={titleId}
      {...({ closedby: "any" } as object)}
      onClose={onClose}
      onClick={lightDismiss}
    >
      <div className="ck-dialog-head">
        <h2 id={titleId} className="ck-dialog-title">
          {connected ? "Solana wallet" : "Connect a wallet"}
        </h2>
        <button
          type="button"
          className="ck-ghost"
          onClick={() => dialogRef.current?.close()}
          aria-label="Close wallet sheet"
        >
          <X className="size-4" aria-hidden="true" />
        </button>
      </div>

      {connected && publicKey ? (
        <section className="ck-panel" aria-label="Connected Solana wallet">
          <div className="ck-current">
            {walletIcon ? (
              <img className="ck-icon" src={walletIcon} alt="" />
            ) : (
              <span className="ck-icon ck-letter" aria-hidden="true">
                {(walletName ?? "S")[0]}
              </span>
            )}
            <div className="ck-current-meta">
              <div className="ck-current-name">{walletName ?? "Solana Wallet"}</div>
              <div className="ck-pill">
                <button
                  type="button"
                  className="ck-pill-copy"
                  onClick={() => void handleCopy()}
                  aria-label="Copy Solana address"
                >
                  <span>{shortenSolanaAddress(publicKey, 6, 4)}</span>
                  {copied ? (
                    <Check className="size-3.5 text-success" aria-hidden="true" />
                  ) : (
                    <Copy className="size-3.5" aria-hidden="true" />
                  )}
                </button>
                <a
                  href={`https://solscan.io/account/${encodeURIComponent(publicKey)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="ck-pill-link"
                  aria-label="View address on Solscan"
                >
                  <ExternalLink className="size-3.5" aria-hidden="true" />
                </a>
              </div>
            </div>
            <button
              type="button"
              className="ck-ghost ck-disconnect-btn"
              onClick={() => void handleDisconnect()}
            >
              Disconnect
            </button>
          </div>
          <p className="ck-muted">
            To use another address, switch accounts in {walletName ?? "your wallet"}; this page follows it.
          </p>
        </section>
      ) : (
        <section className="ck-panel" aria-label="Solana wallets">
          {detectedWallets.length === 0 ? (
            <p className="ck-muted">
              {mobile
                ? "Open this page in a Solana wallet app to connect."
                : `No Solana wallet found in this browser.${missing.length ? " Install one, then reload." : ""}`}
            </p>
          ) : null}

          {detectedWallets.length > 0 || missing.length > 0 ? (
            <ul className="ck-list">
              {detectedWallets.map((option) => (
                <li key={option.id}>
                  <button
                    type="button"
                    className="ck-option"
                    disabled={pendingId !== null}
                    onClick={() => void handlePick(option.id)}
                  >
                    {option.icon ? (
                      <img className="ck-icon" src={option.icon} alt="" />
                    ) : (
                      <span className="ck-icon ck-letter" aria-hidden="true">
                        {option.name[0]}
                      </span>
                    )}
                    <span className="ck-option-name">{option.name}</span>
                    {pendingId === option.id ? (
                      <span className="ck-muted ck-option-meta">Check your wallet…</span>
                    ) : (
                      <span className="ck-muted ck-option-meta">Detected</span>
                    )}
                  </button>
                </li>
              ))}

              {missing.length > 0 ? (
                <li
                  className="ck-list-heading"
                  aria-hidden={detectedWallets.length === 0}
                >
                  {detectedWallets.length > 0 ? "Get a wallet" : ""}
                </li>
              ) : null}

              {missing.map((s) => {
                const openUrl =
                  mobile && s.openIn && typeof window !== "undefined"
                    ? s.openIn(window.location.href)
                    : undefined;
                return (
                  <li key={s.name}>
                    <a
                      className="ck-option ck-suggestion"
                      href={openUrl ?? s.install}
                      target={openUrl ? undefined : "_blank"}
                      rel="noopener noreferrer"
                    >
                      <span className="ck-icon ck-letter" aria-hidden="true">
                        {s.name[0]}
                      </span>
                      <span className="ck-option-name">
                        {openUrl ? `Open in ${s.name}` : s.name}
                      </span>
                      <span className="ck-muted ck-suggestion-cta">
                        {!openUrl ? "Install" : null}
                        <ArrowUpRight className="size-3.5" aria-hidden="true" />
                      </span>
                    </a>
                  </li>
                );
              })}
            </ul>
          ) : null}

          {lastDisconnectWallet ? (
            <p className="ck-note">
              {lastDisconnectWallet} may keep this site authorized after disconnect, so it can reconnect the same address. To use another one, switch accounts in {lastDisconnectWallet} first.
            </p>
          ) : null}

          {error ? (
            <p role="alert" className="ck-error">
              {error}
            </p>
          ) : null}
        </section>
      )}
    </dialog>
  );
}
