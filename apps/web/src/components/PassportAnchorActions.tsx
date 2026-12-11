"use client";

import { useState } from "react";
import { Anchor, CheckCircle2, ExternalLink } from "lucide-react";
import { AgentProgress } from "@/components/motion/agent-progress";
import { CopyableHash } from "@/components/ui/copyable-hash";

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

  const isAnchored = Boolean(signature);

  const handleAnchorMemo = async () => {
    if (isAnchored || anchoring) {
      setErrorMsg("This Strategy Passport is already anchored on Solana and cannot be re-anchored.");
      return;
    }

    setErrorMsg(null);
    setStatusMsg(null);

    const provider =
      (window as unknown as { solana?: SolanaInjectedProvider; solflare?: SolanaInjectedProvider })
        .solana ??
      (window as unknown as { solflare?: SolanaInjectedProvider }).solflare;

    if (!provider || typeof provider.connect !== "function") {
      setErrorMsg(
        "No Solana browser wallet detected. Install Phantom or Solflare to sign the onchain memo."
      );
      return;
    }

    setAnchoring(true);
    try {
      const connected = await provider.connect();
      const account = connected.publicKey?.toBase58() ?? provider.publicKey?.toBase58();
      if (!account) {
        setErrorMsg("Wallet did not return a Solana public key. Please reconnect and try again.");
        return;
      }

      setStatusMsg("Preparing memo");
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
        setErrorMsg("Could not prepare the Solana Memo transaction. Please try again.");
        return;
      }

      const rawBytes = base64ToBytes(data.transaction);
      const base58Message = bytesToBase58(rawBytes);

      setStatusMsg("Awaiting signature");
      if (!provider.request) {
        setErrorMsg("Your wallet does not support direct Solana transaction signing.");
        return;
      }
      const sent = await provider.request({
        method: "signAndSendTransaction",
        params: { message: base58Message },
      });
      const txSig = typeof sent === "string" ? sent : sent?.signature;
      if (!txSig) {
        setErrorMsg("Wallet did not return a transaction signature.");
        return;
      }

      setStatusMsg("Verifying onchain");
      const anchorRes = await fetch(
        `/api/passports/${encodeURIComponent(passportId)}/anchor`,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ signature: txSig }),
        }
      );

      if (anchorRes.status === 409) {
        const conflict = (await anchorRes.json().catch(() => ({}))) as {
          existingSignature?: string;
        };
        if (conflict.existingSignature) {
          setSignature(conflict.existingSignature);
        }
        setErrorMsg("This Strategy Passport is already anchored on Solana and is immutable.");
        return;
      }

      if (!anchorRes.ok) {
        setErrorMsg(
          "Transaction was signed, but onchain memo verification did not pass. Wait a moment and retry."
        );
        return;
      }

      setSignature(txSig);
      setStatusMsg("Gate Pass SPL Memo v2 anchored on Solana Mainnet.");
    } catch {
      setErrorMsg("Could not complete the Solana Memo anchor. Check your wallet connection and try again.");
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
          <p className="mt-0.5 text-[11px] font-caption text-muted">
            Sign a Solana transaction attaching this passport&apos;s SHA-256 &amp; Gate Pass ID to SPL Memo v2 (minimal network fee).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {anchoring ? (
            <div className="inline-flex h-8 items-center rounded-control border border-line bg-surface px-3">
              <AgentProgress label={statusMsg ?? "Anchoring"} compact />
            </div>
          ) : (
            <button
              type="button"
              disabled={isAnchored}
              onClick={handleAnchorMemo}
              className={`inline-flex h-8 items-center gap-1.5 rounded-control px-3 text-xs font-medium transition-colors ${
                isAnchored
                  ? "cursor-not-allowed border border-success/30 bg-success-bg/50 text-success"
                  : "bg-accent text-accent-ink hover:bg-accent-hover"
              }`}
            >
              {isAnchored ? (
                <>
                  <CheckCircle2 className="size-3.5" />
                  Anchored Onchain
                </>
              ) : (
                <>
                  <Anchor className="size-3.5" />
                  Anchor Gate Pass Memo on Solana
                </>
              )}
            </button>
          )}
        </div>
      </div>

      {signature && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded border border-success/30 bg-success-bg/50 px-3 py-2 text-xs">
          <span className="inline-flex flex-wrap items-center gap-2 font-medium text-success">
            <CheckCircle2 className="size-3.5 shrink-0" />
            <span>Verified Onchain Memo Tx:</span>
            <CopyableHash
              value={signature}
              head={4}
              tail={4}
              label="Copy full transaction signature"
            />
          </span>
          <a
            href={`https://solscan.io/tx/${signature}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-[11px] font-semibold text-accent hover:underline"
          >
            View on Solscan
            <ExternalLink className="size-3" />
          </a>
        </div>
      )}

      {statusMsg && !anchoring && !errorMsg && (
        <p className="mt-2 text-[11px] text-success">{statusMsg}</p>
      )}
      {errorMsg && (
        <p className="mt-2 text-[11px] text-danger">{errorMsg}</p>
      )}
    </div>
  );
}
