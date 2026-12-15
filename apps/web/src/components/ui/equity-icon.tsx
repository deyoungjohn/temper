"use client";

import { useState } from "react";
import iconManifest from "../../../public/equities/manifest.json";

const ICON_MAP: Record<string, string> = iconManifest as Record<string, string>;

export function EquityIcon({
  ticker,
  size = 20,
  className = "",
}: {
  ticker: string;
  size?: number;
  className?: string;
}) {
  const [errored, setErrored] = useState(false);
  const src = ICON_MAP[ticker];

  if (!src || errored) {
    const initials = ticker.replace(/x$/i, "").slice(0, 2).toUpperCase();
    return (
      <span
        style={{ width: size, height: size }}
        className={`inline-flex shrink-0 items-center justify-center rounded-full border border-line bg-surface-2 text-[9px] font-bold tracking-tight text-fg ${className}`}
        aria-hidden="true"
      >
        {initials}
      </span>
    );
  }

  return (
    <img
      src={src}
      alt=""
      width={size}
      height={size}
      loading="lazy"
      decoding="async"
      onError={() => setErrored(true)}
      className={`shrink-0 rounded-full border border-line/60 bg-surface-2 object-cover ${className}`}
    />
  );
}
