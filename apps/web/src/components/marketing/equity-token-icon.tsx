"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";

interface EquityTokenIconProps {
  ticker: string;
  mint?: string;
  size?: "sm" | "md" | "lg";
  className?: string;
}

const SIZE_CLASSES = {
  sm: "size-6 text-[10px]",
  md: "size-8 text-[11px]",
  lg: "size-9 text-xs",
} as const;

const FALLBACK_TONES = [
  "bg-[#1d6bff]/15 text-[#5b9cf6] border-[#1d6bff]/30",
  "bg-[#16c784]/15 text-[#16c784] border-[#16c784]/30",
  "bg-[#9575ff]/15 text-[#9575ff] border-[#9575ff]/30",
  "bg-[#f59e0b]/15 text-[#f59e0b] border-[#f59e0b]/30",
];

function toneForTicker(ticker: string): string {
  let hash = 0;
  for (let i = 0; i < ticker.length; i += 1) {
    hash = (hash * 31 + ticker.charCodeAt(i)) >>> 0;
  }
  return FALLBACK_TONES[hash % FALLBACK_TONES.length];
}

export function EquityTokenIcon({
  ticker,
  mint,
  size = "md",
  className,
}: EquityTokenIconProps) {
  const [failed, setFailed] = useState(false);
  const label = ticker.replace(/x$/i, "").slice(0, 2).toUpperCase();

  if (!mint || failed) {
    return (
      <span
        aria-hidden="true"
        className={cn(
          "inline-flex shrink-0 items-center justify-center rounded-full border font-semibold tracking-tight",
          SIZE_CLASSES[size],
          toneForTicker(ticker),
          className
        )}
      >
        {label}
      </span>
    );
  }

  return (
    <span
      className={cn(
        "relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full border border-line bg-surface-2",
        SIZE_CLASSES[size],
        className
      )}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={`/api/pools/icon/${encodeURIComponent(mint)}`}
        alt={`${ticker} icon`}
        loading="lazy"
        decoding="async"
        onError={() => setFailed(true)}
        className="h-full w-full object-cover"
      />
    </span>
  );
}
