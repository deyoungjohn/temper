"use client";

import { useEffect, useMemo, useState } from "react";
import { RefreshCw, SlidersHorizontal } from "lucide-react";
import type { AutoTwapPlan, ClmmDepthLadder, XStockPoolConfig } from "@temper/core";
import { MorphSelect } from "./motion/morph-select";
import { playTabTick } from "@/lib/sound";
import { SteppedRangeSlider } from "@/components/motion/stepped-range-slider";

interface ClmmDepthPanelProps {
  poolAddress: string;
  ticker: string;
  pools?: XStockPoolConfig[];
}

const ORDER_PRESETS = [1_000, 10_000, 25_000, 50_000, 100_000];
const CAP_PRESETS = [15, 25, 50, 75];

export function ClmmDepthPanel({ poolAddress, ticker, pools }: ClmmDepthPanelProps) {
  const [activeAddress, setActiveAddress] = useState(poolAddress);
  const [orderUsd, setOrderUsd] = useState(25_000);
  const [maxSlippageBps, setMaxSlippageBps] = useState(50);
  const [refreshNonce, setRefreshNonce] = useState(0);
  const [ladder, setLadder] = useState<ClmmDepthLadder | null>(null);
  const [twap, setTwap] = useState<AutoTwapPlan | null>(null);
  const [loading, setLoading] = useState(false);

  // Sync if parent poolAddress prop changes (e.g. inside PineTerminal)
  useEffect(() => {
    setActiveAddress(poolAddress);
  }, [poolAddress]);

  const activePool = useMemo(
    () => pools?.find((p) => p.poolAddress === activeAddress),
    [pools, activeAddress]
  );
  const activeTicker = activePool?.ticker ?? ticker;

  // Debounced live fetch so dragging sliders feels smooth without hammering the API
  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(
          `/api/pools/${activeAddress}/depth?orderUsd=${orderUsd}&maxSlippageBps=${maxSlippageBps}`
        );
        const json = (await res.json()) as { ladder: ClmmDepthLadder; twap: AutoTwapPlan };
        if (!cancelled) {
          setLadder(json.ladder);
          setTwap(json.twap);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 140);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [activeAddress, orderUsd, maxSlippageBps, refreshNonce]);

  const maxBps = Math.max(
    60,
    maxSlippageBps,
    ...(ladder?.points.map((p) => p.priceImpactBps) ?? [60])
  );

  const estimatedSlippageCostUsd = twap
    ? (orderUsd * (twap.twapRecommended ? twap.slicedImpactBps : twap.singleShotImpactBps)) / 10_000
    : 0;

  return (
    <div className="space-y-4 rounded-xl border border-line bg-bg-soft p-4">
      {/* Header + Pool Switcher + Refresh */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-fg">
            Raydium CLMM Depth Curve &amp; Auto-TWAP Sizer ({activeTicker})
          </h3>
          <p className="text-xs text-muted">
            Click any ladder tier or drag the levers below to simulate Jupiter Swap V1 impact &amp; TWAP slicing.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {pools && pools.length > 1 ? (
            <MorphSelect
              value={activeAddress}
              onValueChange={(next) => setActiveAddress(next)}
              options={pools.map((p) => ({
                value: p.poolAddress,
                label: `${p.ticker} · ${p.pairLabel}`,
                badge: p.tier === "primary" ? "Primary" : "Secondary",
              }))}
              className="w-48"
              align="right"
            />
          ) : null}

          <button
            type="button"
            onClick={() => {
              playTabTick();
              setRefreshNonce((n) => n + 1);
            }}
            disabled={loading}
            className="inline-flex h-9 items-center gap-1.5 rounded-control border border-line bg-surface px-3 text-xs font-medium text-fg transition-colors hover:bg-surface-2 disabled:opacity-50"
          >
            <RefreshCw className={`size-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>{ladder?.source === "jupiter-live" ? "Jupiter Live" : "Refresh"}</span>
          </button>
        </div>
      </div>

      {/* Clickable 5-Tier Depth Ladder */}
      {ladder && (
        <div className="space-y-1.5">
          {ladder.points.map((pt) => {
            const widthPct = Math.min(100, Math.max(4, (pt.priceImpactBps / maxBps) * 100));
            const overCap = pt.priceImpactBps > maxSlippageBps;
            const isSelected = pt.orderSizeUsd === orderUsd;
            return (
              <button
                key={pt.orderSizeUsd}
                type="button"
                onClick={() => {
                  playTabTick();
                  setOrderUsd(pt.orderSizeUsd);
                }}
                className={`grid w-full grid-cols-12 items-center gap-2 rounded-control px-2.5 py-1.5 text-left text-xs transition-colors ${
                  isSelected
                    ? "bg-surface-2 ring-1 ring-accent/60"
                    : "hover:bg-surface/80"
                }`}
              >
                <div className="col-span-3 font-mono font-medium text-fg tabular-nums">
                  ${pt.orderSizeUsd.toLocaleString()}
                </div>
                <div className="col-span-6 h-2.5 overflow-hidden rounded-full bg-surface-2">
                  <div
                    className={`h-full rounded-full transition-[width] duration-200 ${
                      overCap ? "bg-danger" : "bg-success"
                    }`}
                    style={{ width: `${widthPct}%` }}
                  />
                </div>
                <div
                  className={`col-span-3 text-right font-mono tabular-nums ${
                    overCap ? "text-danger" : "text-success"
                  }`}
                >
                  {pt.priceImpactBps.toFixed(2)} bps
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Interactive Levers (Order Size + Slippage Cap Sliders & Presets) */}
      <div className="grid gap-4 border-t border-line pt-4 md:grid-cols-2">
        {/* Order Size Lever */}
        <div className="space-y-2.5 rounded-control border border-line bg-surface p-3.5">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="clmm-order-slider" className="inline-flex items-center gap-1.5 text-xs font-medium text-fg">
              <SlidersHorizontal className="size-3.5 text-accent" />
              Order Size (USD)
            </label>
            <input
              type="number"
              min={100}
              max={250_000}
              step={500}
              value={orderUsd}
              onChange={(e) => setOrderUsd(Math.max(100, Number(e.target.value) || 100))}
              className="w-28 rounded border border-line bg-bg px-2.5 py-1 text-right font-mono text-xs text-fg tabular-nums focus:border-accent focus:outline-none"
            />
          </div>
          <SteppedRangeSlider
            id="clmm-order-slider"
            label="Order Size (USD)"
            min={100}
            max={100_000}
            step={500}
            tickCount={9}
            value={Math.min(100_000, orderUsd)}
            onChange={setOrderUsd}
            formatValue={(v) => `$${v.toLocaleString()}`}
          />
          <div className="flex flex-wrap gap-1.5">
            {ORDER_PRESETS.map((sz) => (
              <button
                key={sz}
                type="button"
                onClick={() => {
                  playTabTick();
                  setOrderUsd(sz);
                }}
                className={`rounded-full border px-2.5 py-0.5 font-mono text-[11px] transition-colors ${
                  orderUsd === sz
                    ? "border-accent bg-accent text-accent-ink font-semibold"
                    : "border-line bg-bg-soft text-muted hover:text-fg"
                }`}
              >
                ${sz >= 1000 ? `${sz / 1000}K` : sz}
              </button>
            ))}
          </div>
        </div>

        {/* Max Slippage Cap Lever */}
        <div className="space-y-2.5 rounded-control border border-line bg-surface p-3.5">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="clmm-cap-slider" className="inline-flex items-center gap-1.5 text-xs font-medium text-fg">
              <SlidersHorizontal className="size-3.5 text-warn" />
              Max Slippage Cap (bps)
            </label>
            <input
              type="number"
              min={5}
              max={200}
              step={5}
              value={maxSlippageBps}
              onChange={(e) => setMaxSlippageBps(Math.max(5, Math.min(200, Number(e.target.value) || 50)))}
              className="w-20 rounded border border-line bg-bg px-2.5 py-1 text-right font-mono text-xs text-fg tabular-nums focus:border-accent focus:outline-none"
            />
          </div>
          <SteppedRangeSlider
            id="clmm-cap-slider"
            label="Max Slippage Cap (bps)"
            min={5}
            max={150}
            step={5}
            tickCount={7}
            tone="warn"
            value={Math.min(150, maxSlippageBps)}
            onChange={setMaxSlippageBps}
            formatValue={(v) => `${v} bps`}
          />
          <div className="flex flex-wrap gap-1.5">
            {CAP_PRESETS.map((cap) => (
              <button
                key={cap}
                type="button"
                onClick={() => {
                  playTabTick();
                  setMaxSlippageBps(cap);
                }}
                className={`rounded-full border px-2.5 py-0.5 font-mono text-[11px] transition-colors ${
                  maxSlippageBps === cap
                    ? "border-accent bg-accent text-accent-ink font-semibold"
                    : "border-line bg-bg-soft text-muted hover:text-fg"
                }`}
              >
                {cap} bps
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Real-Time Auto-TWAP Verdict Banner */}
      <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
        {loading || !twap ? (
          <span className="text-muted">Recalculating Jupiter Swap V1 depth &amp; TWAP plan...</span>
        ) : twap.twapRecommended ? (
          <div className="flex-1 rounded-control border border-warn/35 bg-warn-bg/60 px-3.5 py-2.5 text-fg">
            <span className="font-semibold text-warn">Auto-TWAP Triggered:</span>{" "}
            Split into <strong>{twap.sliceCount}× ${twap.sliceUsd.toLocaleString()}</strong> every{" "}
            <strong>{twap.intervalSec}s</strong> · Impact drops{" "}
            <span className="font-mono">{twap.singleShotImpactBps.toFixed(1)} bps</span> →{" "}
            <strong className="font-mono text-success">{twap.slicedImpactBps.toFixed(1)} bps</strong>{" "}
            (saves <span className="font-mono">{twap.bpsSaved.toFixed(1)} bps</span> · est. drag{" "}
            <span className="font-mono">${estimatedSlippageCostUsd.toFixed(2)}</span>)
          </div>
        ) : (
          <div className="flex-1 rounded-control border border-success/35 bg-success-bg/50 px-3.5 py-2.5 text-fg">
            <span className="font-semibold text-success">Single-Shot OK:</span>{" "}
            <strong className="font-mono">{twap.singleShotImpactBps.toFixed(2)} bps</strong>{" "}
            (≤ {twap.maxSlippageBps} bps cap · est. slippage cost{" "}
            <strong className="font-mono">${estimatedSlippageCostUsd.toFixed(2)}</strong>)
          </div>
        )}
      </div>
    </div>
  );
}
