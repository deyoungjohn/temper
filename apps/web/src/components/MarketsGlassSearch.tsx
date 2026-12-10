"use client";

import { useMemo } from "react";
import { useRouter } from "next/navigation";
import { Globe, Layers } from "lucide-react";
import type { PoolSearchResult, XStockPoolConfig } from "@temper/core";
import { GlassSearch, type GlassSearchLayer } from "./ui/glass-search";

export function MarketsGlassSearch({ pools }: { pools: readonly XStockPoolConfig[] }) {
  const router = useRouter();

  const layers: GlassSearchLayer[] = useMemo(
    () => [
      {
        value: "xstocks",
        label: "xStocks",
        icon: <Layers className="size-3.5 text-accent" />,
        items: pools.map((p) => ({
          value: p.poolAddress,
          label: `${p.ticker} · ${p.pairLabel}`,
          description: `${p.dex} · ${p.poolAddress.slice(0, 8)}…`,
          badge: p.tier === "primary" ? "Primary" : "Secondary",
          keywords: [p.ticker, p.globalRefSymbol, p.poolAddress],
        })),
      },
      {
        value: "solana",
        label: "Solana",
        icon: <Globe className="size-3.5 text-success" />,
        search: async (query, signal) => {
          const res = await fetch(`/api/pools?query=${encodeURIComponent(query)}`, { signal });
          const json = (await res.json()) as { pools?: PoolSearchResult[] };
          return (json.pools ?? []).slice(0, 8).map((p) => ({
            value: p.poolAddress,
            label: p.name,
            description: `${p.dexId || "solana"} · ${p.poolAddress.slice(0, 8)}…`,
            badge: `24h $${(p.volume24hUsd / 1000).toFixed(0)}K`,
          }));
        },
      },
    ],
    [pools]
  );

  return (
    <GlassSearch
      layers={layers}
      label="Search verified xStocks or any Solana pool"
      placeholder="Search xStocks, SOL, BONK, JUP or paste pool address…"
      className="w-full max-w-md"
      onAction={(item) => {
        router.push(`/app?pool=${encodeURIComponent(item.value)}`);
      }}
      onSubmitRaw={(q) => {
        if (/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(q)) {
          router.push(`/app?pool=${encodeURIComponent(q)}`);
        }
      }}
      empty="No matching Solana pools. Paste a 32–44 char pool address and press Enter."
    />
  );
}
