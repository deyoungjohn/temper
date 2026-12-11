"use client";

import { useState } from "react";
import { Check, Copy, ExternalLink } from "lucide-react";
import { playTabTick } from "@/lib/sound";
import { cn } from "@/lib/utils";

export interface CopyableHashProps {
  /** Full untruncated hash, signature, or address copied to the clipboard. */
  value: string;
  /** Number of leading characters to display (default 4). */
  head?: number;
  /** Number of trailing characters to display (default 4). */
  tail?: number;
  /** Optional external explorer link (e.g., Solscan tx or account URL). */
  href?: string;
  /** Accessible label for the copy button. */
  label?: string;
  className?: string;
}

export function shortenHash(value: string, head = 4, tail = 4): string {
  if (!value) return "";
  if (value.length <= head + tail + 3) return value;
  return `${value.slice(0, head)}...${value.slice(-tail)}`;
}

/**
 * Renders a compact shortened hash/address (e.g., d51a...0860 or 49i...yw6)
 * while letting users copy the exact full value in one click.
 */
export function CopyableHash({
  value,
  head = 4,
  tail = 4,
  href,
  label = "Copy full value",
  className,
}: CopyableHashProps) {
  const [copied, setCopied] = useState(false);
  const shortText = shortenHash(value, head, tail);

  const handleCopy = async (e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await navigator.clipboard.writeText(value);
      playTabTick();
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Ignore clipboard API denials in restricted contexts
    }
  };

  return (
    <span
      className={cn("inline-flex max-w-full items-center gap-1.5 tabular-nums", className)}
      title={value}
    >
      {href ? (
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(e) => e.stopPropagation()}
          className="inline-flex items-center gap-1 font-medium text-accent hover:underline"
        >
          <span>{shortText}</span>
          <ExternalLink className="size-3 shrink-0 opacity-75" aria-hidden="true" />
        </a>
      ) : (
        <span className="font-medium text-fg">{shortText}</span>
      )}

      <button
        type="button"
        onClick={handleCopy}
        aria-label={copied ? "Copied" : label}
        title={copied ? "Copied!" : `Copy ${value}`}
        className="inline-flex size-5 shrink-0 items-center justify-center rounded border border-line bg-surface-2/80 text-muted transition-colors hover:border-line-strong hover:text-fg"
      >
        {copied ? (
          <Check className="size-3 text-success" aria-hidden="true" />
        ) : (
          <Copy className="size-3" aria-hidden="true" />
        )}
      </button>
    </span>
  );
}
