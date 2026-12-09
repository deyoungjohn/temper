"use client";

import { useEffect, useState } from "react";
import type { AutoTwapPlan, ClmmDepthLadder } from "@temper/core";

interface ClmmDepthPanelProps {
  poolAddress: string;
  ticker: string;
}

export function ClmmDepthPanel({ poolAddress, ticker }: ClmmDepthPanelProps) {
  const [orderUsd, setOrderUsd] = useState(25000);
  const [maxSlippageBps, setMaxSlippageBps] = useState(50);
  const [ladder, setLadder] = useState<ClmmDepthLadder | null>(null);
  const [twap, setTwap] = useState<AutoTwapPlan | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      try {
        const res = await fetch(
          `/api/pools/${poolAddress}/depth?orderUsd=${orderUsd}&maxSlippageBps=${maxSlippageBps}`
        );
        const json = (await res.json()) as { ladder: ClmmDepthLadder; twap: AutoTwapPlan };
        if (!cancelled) {
          setLadder(json.ladder);
          setTwap(json.twap);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, [poolAddress, orderUsd, maxSlippageBps]);

  const maxBps = Math.max(
    60,
    ...(ladder?.points.map((p) => p.priceImpactBps) ?? [60])
  );

  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-white">
            Raydium CLMM Depth Curve &amp; Auto-TWAP Sizer ({ticker})
          </h3>
          <p className="text-xs text-slate-400">
            Parallel quote ladder ($100 → $50K) with automatic TWAP slicing above {maxSlippageBps} bps
          </p>
        </div>
        <span className="rounded border border-slate-700 bg-slate-950 px-2 py-0.5 text-[11px] text-slate-300">
          {ladder?.source === "jupiter-live" ? "Jupiter Live" : "CLMM Curve Model"}
        </span>
      </div>

      {/* Depth Bar Curve */}
      {ladder && (
        <div className="mb-4 space-y-2">
          {ladder.points.map((pt) => {
            const widthPct = Math.min(100, Math.max(3, (pt.priceImpactBps / maxBps) * 100));
            const overCap = pt.priceImpactBps > maxSlippageBps;
            return (
              <div key={pt.orderSizeUsd} className="grid grid-cols-12 items-center gap-2 text-xs">
                <div className="col-span-3 font-mono text-slate-300">
                  ${pt.orderSizeUsd.toLocaleString()}
                </div>
                <div className="col-span-6 h-2.5 overflow-hidden rounded-full bg-slate-800">
                  <div
                    className={`h-full rounded-full transition-all ${
                      overCap ? "bg-rose-500" : "bg-emerald-500"
                    }`}
                    style={{ width: `${widthPct}%` }}
                  />
                </div>
                <div
                  className={`col-span-3 text-right font-mono ${
                    overCap ? "text-rose-300" : "text-emerald-300"
                  }`}
                >
                  {pt.priceImpactBps.toFixed(2)} bps
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Interactive Auto-TWAP Sizer */}
      <div className="flex flex-col gap-3 border-t border-slate-800 pt-3">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <label className="text-xs text-slate-400">Order ($)</label>
          <input
            type="number"
            min={100}
            step={1000}
            value={orderUsd}
            onChange={(e) => setOrderUsd(Math.max(100, Number(e.target.value) || 100))}
            className="w-28 rounded border border-slate-700 bg-slate-950 px-2.5 py-1 font-mono text-xs text-white focus:border-sky-500 focus:outline-none"
          />
          <label className="text-xs text-slate-400">Cap (bps)</label>
          <input
            type="number"
            min={5}
            max={500}
            value={maxSlippageBps}
            onChange={(e) => setMaxSlippageBps(Math.max(5, Number(e.target.value) || 50))}
            className="w-20 rounded border border-slate-700 bg-slate-950 px-2.5 py-1 font-mono text-xs text-white focus:border-sky-500 focus:outline-none"
          />
        </div>

        <div className="flex items-center text-xs">
          {loading || !twap ? (
            <span className="text-slate-400">Sizing order...</span>
          ) : twap.twapRecommended ? (
            <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-amber-200">
              Auto-TWAP: <strong>{twap.sliceCount}× ${twap.sliceUsd.toLocaleString()}</strong> /{" "}
              {twap.intervalSec}s · {twap.singleShotImpactBps.toFixed(1)} →{" "}
              <strong className="text-emerald-300">{twap.slicedImpactBps.toFixed(1)} bps</strong> (saves{" "}
              {twap.bpsSaved.toFixed(1)} bps)
            </div>
          ) : (
            <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-emerald-200">
              Single-shot OK: <strong>{twap.singleShotImpactBps.toFixed(2)} bps</strong> (≤{" "}
              {twap.maxSlippageBps} bps cap)
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
