"use client";

import { useState } from "react";
import { Anchor, CheckCircle2, ExternalLink, Loader2, Sparkles } from "lucide-react";

const BASE58_ALPHABET = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";

function bytesToBase58(bytes: Uint8Array): string {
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

function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

interface SolanaInjectedProvider {
  isPhantom?: boolean;
  isSolflare?: boolean;
  publicKey?: { toBase58(): string };
  connect: () => Promise<{ publicKey: { toBase58(): string } }>;
  request?: (args: {
    method: string;
    params?: Record<string, unknown>;
  }) => Promise<{ signature?: string } | string>;
}

interface PassportAnchorActionsProps {
  passportId: string;
  initialSignature: string | null;
}

export function PassportAnchorActions({
  passportId,
  initialSignature,
}: PassportAnchorActionsProps) {
  const [signature, setSignature] = useState<string | null>(initialSignature);
  const [anchoring, setAnchoring] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const origin =
    typeof window !== "undefined" ? window.location.origin : "https://temper.incepture.dev";
  const actionUrl = `${origin}/api/actions/mirror/${encodeURIComponent(passportId)}`;
  const dialToUrl = `https://dial.to/?action=solana-action:${encodeURIComponent(actionUrl)}`;

  const handleAnchorMemo = async () => {
    setErrorMsg(null);
    setStatusMsg(null);

    const provider = (
      window as unknown as { solana?: SolanaInjectedProvider; solflare?: SolanaInjectedProvider }
    ).solana ?? (window as unknown as { solflare?: SolanaInjectedProvider }).solflare;

    if (!provider || typeof provider.connect !== "function") {
      setErrorMsg(
        "No Solana browser wallet detected (Phantom / Solflare). Use 'Open in Dial.to Blink' to sign with any wallet."
      );
      return;
    }

    setAnchoring(true);
    try {
      const connected = await provider.connect();
      const account = connected.publicKey?.toBase58() ?? provider.publicKey?.toBase58();
      if (!account) {
        throw new Error("Wallet did not return a Solana public key.");
      }

      setStatusMsg("Building SPL Memo v2 VersionedTransaction…");
      const res = await fetch(
        `/api/actions/mirror/${encodeURIComponent(passportId)}?mode=anchor`,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ account }),
        }
      );
      const data = (await res.json()) as {
        transaction?: string;
        message?: string;
      };
      if (!res.ok || !data.transaction) {
        throw new Error(data.message ?? "Failed to prepare Solana Memo transaction.");
      }

      const rawBytes = base64ToBytes(data.transaction);
      const base58Message = bytesToBase58(rawBytes);

      setStatusMsg("Waiting for wallet signature on Solana Mainnet…");
      if (!provider.request) {
        throw new Error("Wallet does not support signAndSendTransaction RPC. Use Dial.to Blink.");
      }
      const sent = await provider.request({
        method: "signAndSendTransaction",
        params: { message: base58Message },
      });
      const txSig = typeof sent === "string" ? sent : sent?.signature;
      if (!txSig) {
        throw new Error("Wallet did not return a transaction signature.");
      }

      // Persist confirmed signature on the passport
      await fetch(`/api/passports/${encodeURIComponent(passportId)}/anchor`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ signature: txSig }),
      });

      setSignature(txSig);
      setStatusMsg("Gate Pass SPL Memo v2 anchored on Solana Mainnet.");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to anchor Memo on Solana.");
    } finally {
      setAnchoring(false);
    }
  };

  return (
    <div className="mt-4 rounded-control border border-line bg-bg-soft p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-fg">
            <Anchor className="size-3.5 text-accent" />
            Onchain Solana SPL Memo v2 Receipt
          </div>
          <p className="mt-0.5 text-[11px] text-muted">
            Sign a real Solana <code className="font-mono">VersionedTransaction</code> attaching
            this passport&apos;s SHA-256 &amp; Gate Pass ID to SPL Memo v2 (~0.000005 SOL).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={anchoring}
            onClick={handleAnchorMemo}
            className="inline-flex h-8 items-center gap-1.5 rounded-control bg-accent px-3 text-xs font-medium text-accent-ink hover:bg-accent-hover disabled:opacity-60"
          >
            {anchoring ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : (
              <Anchor className="size-3.5" />
            )}
            {anchoring ? "Anchoring…" : "Anchor Gate Pass Memo on Solana"}
          </button>

          <a
            href={dialToUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-8 items-center gap-1.5 rounded-control border border-line bg-surface px-3 text-xs font-medium text-fg hover:bg-surface-2"
          >
            <Sparkles className="size-3.5 text-preview" />
            Open in Dial.to Blink
            <ExternalLink className="size-3" />
          </a>
        </div>
      </div>

      {signature && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded border border-success/30 bg-success-bg/50 px-3 py-2 text-xs">
          <span className="inline-flex items-center gap-1.5 font-medium text-success">
            <CheckCircle2 className="size-3.5" />
            Verified Onchain Memo Tx:
            <code className="font-mono text-fg">
              {signature.slice(0, 12)}…{signature.slice(-8)}
            </code>
          </span>
          <a
            href={`https://solscan.io/tx/${signature}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-accent hover:underline"
          >
            View on Solscan
            <ExternalLink className="size-3" />
          </a>
        </div>
      )}

      {statusMsg && !errorMsg && (
        <p className="mt-2 text-[11px] text-success">{statusMsg}</p>
      )}
      {errorMsg && (
        <p className="mt-2 text-[11px] text-danger">{errorMsg}</p>
      )}
    </div>
  );
}
