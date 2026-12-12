"use client";

import { useMemo } from "react";
import { useRouter } from "next/navigation";
import { Globe } from "lucide-react";
import type { PoolSearchResult, XStockPoolConfig } from "@temper/core";
import {
  BackpackLogo,
  PreStocksLogo,
  XStocksLogo,
} from "@/components/brand/issuer-logos";
import { GlassSearch, type GlassSearchLayer } from "./ui/glass-search";

export function MarketsGlassSearch({ pools }: { pools: readonly XStockPoolConfig[] }) {
  const router = useRouter();

  const layers: GlassSearchLayer[] = useMemo(() => {
    const xStocksPools = pools.filter((p) => (p.issuer ?? "xStocks") === "xStocks");
    const backpackPools = pools.filter((p) => p.issuer === "Backpack");
    const preStocksPools = pools.filter((p) => p.issuer === "PreStocks");
    return [
      {
        value: "xstocks",
        label: "xStocks",
        icon: <XStocksLogo className="size-3.5" />,
        items: xStocksPools.map((p) => ({
          value: p.poolAddress,
          label: `${p.ticker} · ${p.pairLabel}`,
          description: `${p.dex} · ${p.poolAddress.slice(0, 3)}...${p.poolAddress.slice(-3)}`,
          badge: "xStocks",
          keywords: [p.ticker, p.globalRefSymbol, p.poolAddress, "xstocks"],
        })),
      },
      {
        value: "backpack",
        label: "Backpack",
        icon: <BackpackLogo className="size-3.5" />,
        items: backpackPools.map((p) => ({
          value: p.poolAddress,
          label: `${p.ticker} · ${p.pairLabel}`,
          description: `${p.dex} · ${p.poolAddress.slice(0, 3)}...${p.poolAddress.slice(-3)}`,
          badge: "Backpack",
          keywords: [p.ticker, p.globalRefSymbol, p.poolAddress, "backpack"],
        })),
      },
      {
        value: "prestocks",
        label: "PreStocks",
        icon: <PreStocksLogo className="size-3.5" />,
        items: preStocksPools.map((p) => ({
          value: p.poolAddress,
          label: `${p.ticker} · ${p.pairLabel}`,
          description: `${p.dex} · ${p.poolAddress.slice(0, 3)}...${p.poolAddress.slice(-3)}`,
          badge: "PreStocks",
          keywords: [p.ticker, p.globalRefSymbol, p.poolAddress, "prestocks"],
        })),
      },
      {
        value: "onchain",
        label: "Onchain",
        icon: <Globe className="size-3.5 text-success" />,
        search: async (query, signal) => {
          const res = await fetch(`/api/pools?query=${encodeURIComponent(query)}`, { signal });
          const json = (await res.json()) as { pools?: PoolSearchResult[] };
          return (json.pools ?? []).slice(0, 8).map((p) => ({
            value: p.poolAddress,
            label: p.name,
            description: `${p.dexId || "solana"} · ${p.poolAddress.slice(0, 3)}...${p.poolAddress.slice(-3)}`,
            badge: `24h $${(p.volume24hUsd / 1000).toFixed(0)}K`,
          }));
        },
      },
    ];
  }, [pools]);

  return (
    <GlassSearch
      layers={layers}
      label="Search verified tokenized equities or paste pool address"
      placeholder="Search NVDAx, SPCX, MU, OPENAI…"
      className="w-full sm:w-[320px] lg:w-[360px]"
      onAction={(item) => {
        router.push(`/app/backtester?pool=${encodeURIComponent(item.value)}`);
      }}
      onSubmitRaw={(q) => {
        if (/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(q)) {
          router.push(`/app/backtester?pool=${encodeURIComponent(q)}`);
        }
      }}
      empty="No matching equity pools. Paste a pool address and press Enter."
    />
  );
}
