"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  Activity,
  CheckCircle2,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import type {
  BotTradeDirection,
  CycleSimulationNode,
  CycleSimulationResult,
} from "@temper/core";
import { CycleSimulationCanvas } from "@/components/CycleSimulationCanvas";
import { useToast } from "@/components/motion/animated-toast-stack";
import { RangeSlider } from "@/components/motion/range-slider";
import { cn } from "@/lib/utils";

interface DemoPreset {
  id: string;
  name: string;
  ticker: string;
  spotUsd: number;
  direction: BotTradeDirection;
  funding: "USDC" | "SOL";
  orderUsd: number;
  dailyCapUsd: number;
  maxBasisBps: number;
  scheduleLabel: string;
  basisBps: number;
}

const DEMO_PRESETS: readonly DemoPreset[] = [
  {
    id: "nvdax-dca",
    name: "NVDAx 5m DCA (Live Test)",
    ticker: "NVDAx",
    spotUsd: 128.4,
    direction: "BUY",
    funding: "USDC",
    orderUsd: 1.5,
    dailyCapUsd: 6,
    maxBasisBps: 75,
    scheduleLabel: "Every 5m",
    basisBps: 9,
  },
  {
    id: "metax-buy",
    name: "METAx Buy (Every 2m)",
    ticker: "METAx",
    spotUsd: 675.2,
    direction: "BUY",
    funding: "USDC",
    orderUsd: 1,
    dailyCapUsd: 5,
    maxBasisBps: 75,
    scheduleLabel: "Every 2m",
    basisBps: 11,
  },
  {
    id: "googlx-sell",
    name: "GOOGLx Sell (Every 2m)",
    ticker: "GOOGLx",
    spotUsd: 267.5,
    direction: "SELL",
    funding: "USDC",
    orderUsd: 1,
    dailyCapUsd: 6,
    maxBasisBps: 75,
    scheduleLabel: "Every 2m",
    basisBps: 22,
  },
  {
    id: "spcxx-both",
    name: "SPCXx Two-Way Momentum",
    ticker: "SPCXx",
    spotUsd: 147.0,
    direction: "AUTO",
    funding: "USDC",
    orderUsd: 1,
    dailyCapUsd: 4,
    maxBasisBps: 75,
    scheduleLabel: "Every 2m",
    basisBps: 6,
  },
];

interface SimulatedLiveFill {
  id: string;
  timeLabel: string;
  side: "BUY" | "SELL";
  route: string;
  notionalUsd: number;
  outputLabel: string;
  basisBps: number | null;
  status: "Executed" | "Blocked";
  detail: string;
  sigShort: string;
}

function buildMockSimulation(params: {
  preset: DemoPreset;
  direction: BotTradeDirection;
  funding: "USDC" | "SOL";
  orderUsd: number;
  dailyCapUsd: number;
  maxBasisBps: number;
}): CycleSimulationResult {
  const { preset, direction, funding, orderUsd, dailyCapUsd, maxBasisBps } = params;
  const fundingUsdPrice = funding === "SOL" ? 185.0 : 1.0;
  const startFunding = funding === "SOL" ? 0.35 : 42.5;
  const startEquity = Number(((dailyCapUsd * 1.4) / preset.spotUsd).toFixed(5));
  const fillCount = Math.max(1, Math.min(4, Math.floor(dailyCapUsd / Math.max(0.5, orderUsd))));
  const now = Date.now();

  let curFunding = startFunding;
  let curEquity = startEquity;
  const nodes: CycleSimulationNode[] = [
    {
      step: 1,
      kind: "START",
      badge: "Live Wallet",
      timestampIso: new Date(now).toISOString(),
      offsetLabel: "Now",
      headline: `${curFunding.toFixed(2)} ${funding} · ${curEquity.toFixed(4)} ${preset.ticker}`,
      detail: `Cap $${dailyCapUsd.toFixed(2)}/24h · $${orderUsd.toFixed(2)}/fill · ±${maxBasisBps} bps (${preset.scheduleLabel}).`,
      soldLabel: null,
      boughtLabel: null,
      balanceWarning: null,
      notionalUsd: null,
      assetDelta: null,
      balancesAfter: {
        fundingSymbol: funding,
        fundingAmount: curFunding,
        equitySymbol: preset.ticker,
        equityAmount: curEquity,
      },
      quoteLabel: `Live basis: ${preset.basisBps} bps`,
    },
  ];

  let spentUsd = 0;
  for (let i = 0; i < fillCount; i++) {
    const legSide: "BUY" | "SELL" =
      direction === "AUTO" ? (i % 2 === 0 ? "BUY" : "SELL") : direction;
    const eqDelta = orderUsd / preset.spotUsd;
    const fundDelta = orderUsd / fundingUsdPrice;
    spentUsd += orderUsd;

    if (legSide === "BUY") {
      curFunding = Math.max(0, curFunding - fundDelta);
      curEquity += eqDelta;
    } else {
      curEquity = Math.max(0, curEquity - eqDelta);
      curFunding += fundDelta;
    }

    nodes.push({
      step: i + 2,
      kind: legSide,
      badge: legSide === "BUY" ? `Buy ${preset.ticker}` : `Sell ${preset.ticker}`,
      timestampIso: new Date(now + (i + 1) * 120_000).toISOString(),
      offsetLabel: `+${(i + 1) * 2}m`,
      headline:
        legSide === "BUY"
          ? `+${eqDelta.toFixed(4)} ${preset.ticker}`
          : `+${fundDelta.toFixed(funding === "SOL" ? 4 : 2)} ${funding}`,
      detail: `Fill ${i + 1} of ${fillCount} · $${spentUsd.toFixed(2)} / $${dailyCapUsd.toFixed(2)} cap.`,
      soldLabel:
        legSide === "BUY"
          ? `${fundDelta.toFixed(funding === "SOL" ? 4 : 2)} ${funding} ($${orderUsd.toFixed(2)})`
          : `${eqDelta.toFixed(4)} ${preset.ticker} ($${orderUsd.toFixed(2)})`,
      boughtLabel:
        legSide === "BUY"
          ? `${eqDelta.toFixed(4)} ${preset.ticker}`
          : `${fundDelta.toFixed(funding === "SOL" ? 4 : 2)} ${funding}`,
      balanceWarning: null,
      notionalUsd: orderUsd,
      assetDelta:
        legSide === "BUY"
          ? `+${eqDelta.toFixed(4)} ${preset.ticker}`
          : `-${eqDelta.toFixed(4)} ${preset.ticker}`,
      balancesAfter: {
        fundingSymbol: funding,
        fundingAmount: Number(curFunding.toFixed(funding === "SOL" ? 4 : 2)),
        equitySymbol: preset.ticker,
        equityAmount: Number(curEquity.toFixed(5)),
      },
      quoteLabel: "Jupiter V1 · 2 bps",
    });
  }

  const netFundDelta = curFunding - startFunding;
  const netEqDelta = curEquity - startEquity;
  nodes.push({
    step: nodes.length + 1,
    kind: "SUMMARY",
    badge: "Cycle Complete",
    timestampIso: new Date(now + (fillCount + 1) * 120_000).toISOString(),
    offsetLabel: `+${(fillCount + 1) * 2}m`,
    headline: `${netFundDelta >= 0 ? "+" : ""}${netFundDelta.toFixed(2)} ${funding} · ${netEqDelta >= 0 ? "+" : ""}${netEqDelta.toFixed(4)} ${preset.ticker}`,
    detail: `Previewed ${fillCount} fills ($${spentUsd.toFixed(2)} / $${dailyCapUsd.toFixed(2)} cap).`,
    soldLabel: null,
    boughtLabel: null,
    balanceWarning: null,
    notionalUsd: spentUsd,
    assetDelta: null,
    balancesAfter: {
      fundingSymbol: funding,
      fundingAmount: Number(curFunding.toFixed(funding === "SOL" ? 4 : 2)),
      equitySymbol: preset.ticker,
      equityAmount: Number(curEquity.toFixed(5)),
    },
    quoteLabel: "Interactive demo preview",
  });

  return {
    ticker: preset.ticker,
    fundingAsset: funding,
    tradeDirection: direction,
    scheduleLabel: preset.scheduleLabel,
    walletBalanceSource: "reference",
    quoteSource: "jupiter-v1",
    liveBasisBps: preset.basisBps,
    maxBasisBps,
    basisPassed: preset.basisBps <= maxBasisBps,
    fundingUsdPrice,
    equityUsdPrice: preset.spotUsd,
    buyPriceImpactBps: 2,
    sellPriceImpactBps: 2,
    startingBalances: {
      fundingSymbol: funding,
      fundingAmount: startFunding,
      equitySymbol: preset.ticker,
      equityAmount: startEquity,
    },
    endingBalances: {
      fundingSymbol: funding,
      fundingAmount: Number(curFunding.toFixed(funding === "SOL" ? 4 : 2)),
      equitySymbol: preset.ticker,
      equityAmount: Number(curEquity.toFixed(5)),
    },
    totalFillsPlanned: fillCount,
    totalFillsIn24hCap: Math.floor(dailyCapUsd / Math.max(0.5, orderUsd)),
    totalSimulatedUsd: spentUsd,
    nodes,
    disclaimer:
      "Interactive sandbox simulation using mocked balances and realistic Jupiter V1 fill math. Zero wallet signature or real funds required.",
  };
}

const DEMO_SIGS = [
  "2n2nrT1k…sE1FBu",
  "4jbmRrVR…xEpYoq",
  "43c9uQt3…8eFf7m",
  "CFx2Zjz1…MNje55",
  "3mUr6WPm…T9nnvg",
];

export function TerminalDemoFlow() {
  const toast = useToast();
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [presetId, setPresetId] = useState<string>(DEMO_PRESETS[0]!.id);
  const preset = DEMO_PRESETS.find((p) => p.id === presetId) ?? DEMO_PRESETS[0]!;

  const [direction, setDirection] = useState<BotTradeDirection>(preset.direction);
  const [funding, setFunding] = useState<"USDC" | "SOL">(preset.funding);
  const [orderUsd, setOrderUsd] = useState<number>(preset.orderUsd);
  const [dailyCapUsd, setDailyCapUsd] = useState<number>(preset.dailyCapUsd);
  const [maxBasisBps, setMaxBasisBps] = useState<number>(preset.maxBasisBps);

  // Step 4 fast-forwarded bot execution state
  const [liveFills, setLiveFills] = useState<SimulatedLiveFill[]>([]);
  const [liveSpentUsd, setLiveSpentUsd] = useState(0);
  const [liveBoughtUsd, setLiveBoughtUsd] = useState(0);
  const [liveSoldUsd, setLiveSoldUsd] = useState(0);
  const [liveEquityDelta, setLiveEquityDelta] = useState(0);
  const [liveFundingBal, setLiveFundingBal] = useState(42.5);
  const [liveComplete, setLiveComplete] = useState(false);

  const selectPreset = (nextId: string) => {
    const found = DEMO_PRESETS.find((p) => p.id === nextId);
    if (!found) return;
    setPresetId(found.id);
    setDirection(found.direction);
    setFunding(found.funding);
    setOrderUsd(found.orderUsd);
    setDailyCapUsd(found.dailyCapUsd);
    setMaxBasisBps(found.maxBasisBps);
  };

  const simulation = useMemo(
    () =>
      buildMockSimulation({
        preset,
        direction,
        funding,
        orderUsd,
        dailyCapUsd,
        maxBasisBps,
      }),
    [preset, direction, funding, orderUsd, dailyCapUsd, maxBasisBps]
  );

  // Fast-forward simulated live execution once deployed (Step 4)
  useEffect(() => {
    if (step !== 4) return;
    const totalFills = Math.max(1, Math.min(5, Math.floor(dailyCapUsd / Math.max(0.5, orderUsd))));
    const fundingPrice = funding === "SOL" ? 185 : 1;
    const startFund = funding === "SOL" ? 0.35 : 42.5;

    setLiveFills([]);
    setLiveSpentUsd(0);
    setLiveBoughtUsd(0);
    setLiveSoldUsd(0);
    setLiveEquityDelta(0);
    setLiveFundingBal(startFund);
    setLiveComplete(false);

    let tick = 0;
    let accSpent = 0;
    let accBought = 0;
    let accSold = 0;
    let accEq = 0;
    let accFund = startFund;

    const timer = window.setInterval(() => {
      tick += 1;
      const nowLabel = new Date().toLocaleTimeString("en-US", {
        hour: "numeric",
        minute: "2-digit",
        second: "2-digit",
        timeZone: "UTC",
      });

      if (tick <= totalFills) {
        const legSide: "BUY" | "SELL" =
          direction === "AUTO" ? (tick % 2 === 1 ? "BUY" : "SELL") : direction;
        const eqQty = orderUsd / preset.spotUsd;
        const fundQty = orderUsd / fundingPrice;
        accSpent += orderUsd;

        if (legSide === "BUY") {
          accBought += orderUsd;
          accEq += eqQty;
          accFund = Math.max(0, accFund - fundQty);
        } else {
          accSold += orderUsd;
          accEq -= eqQty;
          accFund += fundQty;
        }

        const fill: SimulatedLiveFill = {
          id: `demo-fill-${tick}`,
          timeLabel: `${nowLabel} UTC`,
          side: legSide,
          route:
            legSide === "BUY"
              ? `${funding} → ${preset.ticker}`
              : `${preset.ticker} → ${funding}`,
          notionalUsd: orderUsd,
          outputLabel:
            legSide === "BUY"
              ? `${eqQty.toFixed(4)} ${preset.ticker}`
              : `${fundQty.toFixed(funding === "SOL" ? 4 : 2)} ${funding}`,
          basisBps: Math.max(2, preset.basisBps + (tick % 3) * 2 - 2),
          status: "Executed",
          detail: "Atomic guarded Jupiter V1 swap confirmed",
          sigShort: DEMO_SIGS[(tick - 1) % DEMO_SIGS.length]!,
        };

        setLiveSpentUsd(accSpent);
        setLiveBoughtUsd(accBought);
        setLiveSoldUsd(accSold);
        setLiveEquityDelta(accEq);
        setLiveFundingBal(accFund);
        setLiveFills((prev) => [fill, ...prev]);
      } else {
        const blockedRow: SimulatedLiveFill = {
          id: `demo-block-${tick}`,
          timeLabel: `${nowLabel} UTC`,
          side: direction === "SELL" ? "SELL" : "BUY",
          route:
            direction === "SELL"
              ? `${preset.ticker} → ${funding}`
              : `${funding} → ${preset.ticker}`,
          notionalUsd: orderUsd,
          outputLabel: "—",
          basisBps: null,
          status: "Blocked",
          detail: `Daily spend cap ($${dailyCapUsd.toFixed(2)}) reached.`,
          sigShort: "Onchain Guard",
        };
        setLiveFills((prev) => [blockedRow, ...prev]);
        setLiveComplete(true);
        window.clearInterval(timer);
      }
    }, 1150);

    return () => window.clearInterval(timer);
  }, [step, preset, direction, funding, orderUsd, dailyCapUsd]);

  const handleDeployMock = () => {
    toast.success(
      "Policy PDA Deployed (Demo)",
      `${preset.name} initialized with $${orderUsd.toFixed(2)}/fill and $${dailyCapUsd.toFixed(2)} daily cap. Streaming live simulated fills...`
    );
    setStep(4);
  };

  const renderConfigForm = (mode: "configure" | "deploy") => (
    <div className="rounded-card border border-line bg-surface p-5 shadow-card sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-4">
        <div>
          <p className="text-xs font-medium text-accent-text">
            {mode === "configure" ? "Step 1 of 3 · Configure Strategy" : "Step 3 of 3 · Deploy Policy PDA"}
          </p>
          <h2 className="mt-1 text-lg font-semibold text-fg">
            {mode === "configure"
              ? "Select a Pine Preset & Risk Levers"
              : "Review Policy PDA & Deploy Automated Bot"}
          </h2>
        </div>
        <span className="rounded-full border border-line bg-bg-soft px-3 py-1 text-[11px] font-medium text-muted">
          0% Protocol Fees · Non-Custodial
        </span>
      </div>

      {/* Preset Selector */}
      <div className="mt-5">
        <p className="text-xs font-medium text-muted">Pine Strategy Preset</p>
        <div className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {DEMO_PRESETS.map((item) => {
            const selected = item.id === presetId;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => selectPreset(item.id)}
                className={cn(
                  "rounded-[10px] border p-3 text-left transition-colors",
                  selected
                    ? "border-accent bg-accent/10 text-fg"
                    : "border-line bg-bg-soft/60 text-muted hover:border-fg/25 hover:text-fg"
                )}
              >
                <p className="text-xs font-semibold text-fg">{item.name}</p>
                <p className="mt-1 text-[11px] text-muted">
                  {item.ticker} · {item.scheduleLabel} · ${item.spotUsd.toFixed(2)}
                </p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Direction & Funding Asset */}
      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        <div>
          <p className="text-xs font-medium text-muted">Trade Direction</p>
          <div className="mt-2 grid grid-cols-3 gap-1.5">
            {(
              [
                { value: "AUTO", label: "Both (Pine)" },
                { value: "BUY", label: "Buy Only" },
                { value: "SELL", label: "Sell Only" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setDirection(opt.value)}
                className={cn(
                  "rounded-[8px] border px-2.5 py-2 text-xs font-medium transition-colors",
                  direction === opt.value
                    ? "border-accent bg-accent text-accent-ink"
                    : "border-line bg-bg-soft text-muted hover:text-fg"
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <p className="text-xs font-medium text-muted">Settlement Asset</p>
          <div className="mt-2 grid grid-cols-2 gap-1.5">
            {(["USDC", "SOL"] as const).map((asset) => (
              <button
                key={asset}
                type="button"
                onClick={() => setFunding(asset)}
                className={cn(
                  "rounded-[8px] border px-3 py-2 text-xs font-medium transition-colors",
                  funding === asset
                    ? "border-accent bg-accent text-accent-ink"
                    : "border-line bg-bg-soft text-muted hover:text-fg"
                )}
              >
                {asset}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Risk Sliders */}
      <div className="mt-6 grid gap-5 sm:grid-cols-3">
        <div className="space-y-2 rounded-[12px] border border-line bg-bg-soft/50 p-4">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-muted">Per-Order Size</span>
            <span className="font-semibold text-fg tabular-nums">${orderUsd.toFixed(2)}</span>
          </div>
          <RangeSlider
            value={orderUsd}
            min={0.5}
            max={5}
            step={0.5}
            onValueChange={(v) => {
              setOrderUsd(v);
              if (v > dailyCapUsd) setDailyCapUsd(Math.ceil(v * 2));
            }}
          />
        </div>

        <div className="space-y-2 rounded-[12px] border border-line bg-bg-soft/50 p-4">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-muted">24h Daily Spend Cap</span>
            <span className="font-semibold text-fg tabular-nums">${dailyCapUsd.toFixed(2)}</span>
          </div>
          <RangeSlider
            value={dailyCapUsd}
            min={2}
            max={20}
            step={1}
            onValueChange={(v) => {
              setDailyCapUsd(v);
              if (orderUsd > v) setOrderUsd(v);
            }}
          />
        </div>

        <div className="space-y-2 rounded-[12px] border border-line bg-bg-soft/50 p-4">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-muted">Onchain Basis Cap</span>
            <span className="font-semibold text-fg tabular-nums">±{maxBasisBps} bps</span>
          </div>
          <RangeSlider
            value={maxBasisBps}
            min={25}
            max={150}
            step={25}
            onValueChange={setMaxBasisBps}
          />
        </div>
      </div>

      {/* Action Footer */}
      <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
        <p className="text-xs text-muted">
          Equity: <strong className="text-fg">{preset.ticker}</strong> · Schedule:{" "}
          <strong className="text-fg">{preset.scheduleLabel}</strong> · Live Basis:{" "}
          <strong className="text-success">{preset.basisBps} bps</strong>
        </p>

        {mode === "configure" ? (
          <button
            type="button"
            onClick={() => setStep(2)}
            className="inline-flex h-10 items-center rounded-control bg-accent px-5 text-xs font-semibold text-accent-ink transition-colors hover:bg-accent-hover"
          >
            Next
          </button>
        ) : (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setStep(2)}
              className="inline-flex h-10 items-center rounded-control border border-line bg-bg-soft px-4 text-xs font-medium text-fg hover:bg-surface-2"
            >
              Back
            </button>
            <button
              type="button"
              onClick={handleDeployMock}
              className="inline-flex h-10 items-center gap-1.5 rounded-control bg-accent px-5 text-xs font-semibold text-accent-ink transition-colors hover:bg-accent-hover"
            >
              <ShieldCheck className="size-4" />
              Deploy Policy PDA
            </button>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="space-y-5">
      {/* Compact Stepper Indicator */}
      <div className="flex flex-wrap items-center justify-center gap-2 text-xs">
        {[
          { num: 1, label: "1. Configure Levers" },
          { num: 2, label: "2. 1-Cycle Simulation" },
          { num: 3, label: "3. Deploy Policy PDA" },
          { num: 4, label: "4. Live Bot Execution" },
        ].map((s) => (
          <span
            key={s.num}
            className={cn(
              "rounded-full border px-3 py-1 text-[11px] font-medium transition-colors",
              step === s.num
                ? "border-accent bg-accent/15 text-accent-text"
                : step > s.num
                ? "border-success/35 bg-success-bg text-success"
                : "border-line bg-surface text-muted"
            )}
          >
            {s.label}
          </span>
        ))}
      </div>

      {/* Step 1: Configure Preset & Levers (only Next button) */}
      {step === 1 ? renderConfigForm("configure") : null}

      {/* Step 2: ONLY the Simulate Canvas + Next */}
      {step === 2 ? (
        <div className="space-y-4">
          <CycleSimulationCanvas
            simulation={simulation}
            onRefresh={() => {}}
            onClose={() => setStep(1)}
          />
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => setStep(1)}
              className="inline-flex h-10 items-center rounded-control border border-line bg-surface px-4 text-xs font-medium text-fg hover:bg-surface-2"
            >
              Back
            </button>
            <button
              type="button"
              onClick={() => setStep(3)}
              className="inline-flex h-10 items-center rounded-control bg-accent px-6 text-xs font-semibold text-accent-ink transition-colors hover:bg-accent-hover"
            >
              Next
            </button>
          </div>
        </div>
      ) : null}

      {/* Step 3: Inputs & Levers + Deploy Policy PDA button */}
      {step === 3 ? renderConfigForm("deploy") : null}

      {/* Step 4: Fast-Forwarded Simulated Live Bot Dashboard */}
      {step === 4 ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-line bg-surface p-5 shadow-card">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-semibold text-fg">{preset.name}</h2>
                <span className="rounded-full bg-bg-soft px-2.5 py-0.5 text-[11px] font-medium text-muted">
                  {direction === "SELL" ? `${preset.ticker} → ${funding}` : `${funding} → ${preset.ticker}`}
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-success-bg px-2.5 py-0.5 text-[11px] font-semibold text-success">
                  <Sparkles className="size-3" />
                  {liveComplete ? "Cap Enforced" : "Executing (Simulated)"}
                </span>
              </div>
              <p className="mt-1 text-xs text-muted tabular-nums">
                Demo Policy PDA: Fdnyrh…IZUAe3 · {preset.scheduleLabel} (fast-forwarded) · AES-256-GCM encrypted
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="inline-flex h-9 items-center gap-1.5 rounded-control border border-line bg-bg-soft px-3.5 text-xs font-medium text-fg hover:bg-surface-2"
              >
                <RotateCcw className="size-3.5" />
                Restart Demo
              </button>
              <Link
                href="/app/terminal"
                className="inline-flex h-9 items-center rounded-control bg-accent px-4 text-xs font-semibold text-accent-ink hover:bg-accent-hover"
              >
                Launch Real Terminal
              </Link>
            </div>
          </div>

          {/* 4 Live Streaming Bot KPIs */}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-card border border-line bg-surface p-4 shadow-card">
              <p className="text-xs text-muted">Overall Volume</p>
              <p className="mt-1.5 text-2xl font-semibold text-fg tabular-nums">
                ${liveSpentUsd.toFixed(2)}
              </p>
              <p className="mt-0.5 text-[11px] text-muted">
                {liveFills.filter((f) => f.status === "Executed").length} confirmed fills · $
                {orderUsd.toFixed(2)}/fill
              </p>
            </div>

            <div className="rounded-card border border-line bg-surface p-4 shadow-card">
              <p className="text-xs text-muted">Total Bought / Sold</p>
              <p className="mt-1.5 text-2xl font-semibold text-fg tabular-nums">
                ${liveBoughtUsd.toFixed(2)} / ${liveSoldUsd.toFixed(2)}
              </p>
              <p className="mt-0.5 text-[11px] text-success tabular-nums">
                {liveEquityDelta >= 0 ? "+" : ""}
                {liveEquityDelta.toFixed(4)} {preset.ticker} net
              </p>
            </div>

            <div className="rounded-card border border-line bg-surface p-4 shadow-card">
              <p className="text-xs text-muted">Mock Wallet Balance</p>
              <p className="mt-1.5 text-2xl font-semibold text-fg tabular-nums">
                {liveFundingBal.toFixed(funding === "SOL" ? 4 : 2)} {funding}
              </p>
              <p className="mt-0.5 text-[11px] text-muted">Updates live on every fill</p>
            </div>

            <div className="rounded-card border border-line bg-surface p-4 shadow-card">
              <div className="flex items-center justify-between text-xs text-muted">
                <span>24h Spend Cap &amp; Firewall</span>
                <span className="font-semibold text-fg tabular-nums">
                  ${liveSpentUsd.toFixed(2)} / ${dailyCapUsd.toFixed(2)}
                </span>
              </div>
              <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-bg-soft">
                <div
                  className={cn(
                    "h-full rounded-full transition-all duration-500",
                    liveSpentUsd >= dailyCapUsd ? "bg-warn" : "bg-accent"
                  )}
                  style={{
                    width: `${Math.min(100, (liveSpentUsd / Math.max(0.5, dailyCapUsd)) * 100)}%`,
                  }}
                />
              </div>
              <p className="mt-2 text-[11px] text-muted">
                ±{maxBasisBps} bps max basis ·{" "}
                {liveFills.filter((f) => f.status === "Blocked").length} blocked
              </p>
            </div>
          </div>

          {/* Live Streaming Execution Log */}
          <div className="overflow-hidden rounded-card border border-line bg-surface shadow-card">
            <div className="flex items-center justify-between border-b border-line px-4 py-3">
              <div className="flex items-center gap-2">
                <Activity className="size-4 text-accent-text" />
                <h3 className="text-sm font-semibold text-fg">
                  Simulated Bot Activity &amp; Execution Log ({liveFills.length})
                </h3>
              </div>
              <span className="text-[11px] text-muted">
                {liveComplete ? "Simulation complete" : "Streaming ticks..."}
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[680px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-line bg-bg-soft/70 text-[11px] font-semibold uppercase tracking-[0.04em] text-muted">
                    <th scope="col" className="px-4 py-2.5">Time (UTC)</th>
                    <th scope="col" className="px-4 py-2.5">Side &amp; Route</th>
                    <th scope="col" className="px-4 py-2.5">Notional</th>
                    <th scope="col" className="px-4 py-2.5">Output</th>
                    <th scope="col" className="px-4 py-2.5">Basis</th>
                    <th scope="col" className="px-4 py-2.5">Status</th>
                    <th scope="col" className="px-4 py-2.5 text-right">Transaction / Detail</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {liveFills.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-8 text-center text-muted">
                        Initializing simulated Policy PDA and waiting for first fast-forwarded tick...
                      </td>
                    </tr>
                  ) : (
                    liveFills.map((row) => (
                      <tr key={row.id} className="transition-colors hover:bg-surface-2/60">
                        <td className="px-4 py-3 text-muted tabular-nums">{row.timeLabel}</td>
                        <td className="px-4 py-3 font-medium text-fg">
                          <span
                            className={cn(
                              "mr-1.5 inline-block rounded px-1.5 py-0.5 text-[10px] font-semibold",
                              row.side === "BUY"
                                ? "bg-success-bg text-success"
                                : "bg-warn-bg text-warn"
                            )}
                          >
                            {row.side}
                          </span>
                          {row.route}
                        </td>
                        <td className="px-4 py-3 text-fg tabular-nums">
                          ${row.notionalUsd.toFixed(2)}
                        </td>
                        <td className="px-4 py-3 text-fg tabular-nums">{row.outputLabel}</td>
                        <td className="px-4 py-3 text-muted tabular-nums">
                          {row.basisBps !== null ? `${row.basisBps.toFixed(1)} bps` : "—"}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={cn(
                              "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold",
                              row.status === "Executed"
                                ? "bg-success-bg text-success"
                                : "bg-warn-bg text-warn"
                            )}
                          >
                            {row.status === "Executed" ? (
                              <CheckCircle2 className="size-3" />
                            ) : (
                              <ShieldAlert className="size-3" />
                            )}
                            {row.status}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right text-muted tabular-nums">
                          {row.status === "Executed" ? (
                            <span className="font-medium text-accent-text">{row.sigShort}</span>
                          ) : (
                            row.detail
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
