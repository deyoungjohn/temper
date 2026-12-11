"use client";

import { useState } from "react";
import { Play, ShieldAlert, ShieldCheck, SlidersHorizontal, Trash2 } from "lucide-react";
import type { FirewallDecision, GatePass, XStockPoolConfig } from "@temper/core";
import { PINE_PRESETS } from "@temper/core/pine";
import { MorphSelect } from "@/components/motion/morph-select";
import { MotionPagination } from "@/components/motion/pagination";
import { SteppedRangeSlider } from "@/components/motion/stepped-range-slider";
import { playTabTick } from "@/lib/sound";

type GatePassMode = "valid" | "missing" | "expired" | "tampered";

interface FirewallAuditEntry {
  id: string;
  timeUtc: string;
  ticker: string;
  notionalUsd: number;
  basisBps: number;
  tvlUsd: number;
  allowed: boolean;
  reason: string;
  memoBytes: number;
}

const SCENARIOS: Array<{
  label: string;
  notionalUsd: number;
  basisBps: number;
  tvlUsd: number;
  dailyLossUsd: number;
  gateMode: GatePassMode;
}> = [
  {
    label: "Clean US Session Order",
    notionalUsd: 250,
    basisBps: 14,
    tvlUsd: 1_800_000,
    dailyLossUsd: 0,
    gateMode: "valid",
  },
  {
    label: "+140 bps Basis Breach",
    notionalUsd: 250,
    basisBps: 140,
    tvlUsd: 1_800_000,
    dailyLossUsd: 0,
    gateMode: "valid",
  },
  {
    label: "Thin Pool ($120K TVL)",
    notionalUsd: 250,
    basisBps: 18,
    tvlUsd: 120_000,
    dailyLossUsd: 0,
    gateMode: "valid",
  },
  {
    label: "Daily Kill-Switch ($310)",
    notionalUsd: 250,
    basisBps: 12,
    tvlUsd: 1_800_000,
    dailyLossUsd: 310,
    gateMode: "valid",
  },
  {
    label: "Tampered Script SHA",
    notionalUsd: 250,
    basisBps: 12,
    tvlUsd: 1_800_000,
    dailyLossUsd: 0,
    gateMode: "tampered",
  },
];

export function FirewallWorkbench({
  pools,
  validScriptSha256,
  thresholdsFingerprint,
  signedGatePasses,
}: {
  pools: XStockPoolConfig[];
  validScriptSha256: string;
  thresholdsFingerprint: string;
  signedGatePasses: Record<string, GatePass>;
}) {
  const [poolAddress, setPoolAddress] = useState(pools[0]!.poolAddress);
  const [notionalUsd, setNotionalUsd] = useState(250);
  const [basisBps, setBasisBps] = useState(14);
  const [tvlUsd, setTvlUsd] = useState(1_800_000);
  const [dailyLossUsd, setDailyLossUsd] = useState(0);
  const [gateMode, setGateMode] = useState<GatePassMode>("valid");

  const [running, setRunning] = useState(false);
  const [latestDecision, setLatestDecision] = useState<FirewallDecision | null>(null);
  const [latestMemo, setLatestMemo] = useState<{ json: string; bytes: number } | null>(null);
  const [auditLog, setAuditLog] = useState<FirewallAuditEntry[]>([]);
  const [logPage, setLogPage] = useState(1);

  const selectedPool = pools.find((p) => p.poolAddress === poolAddress) ?? pools[0]!;
  const guardedSource = PINE_PRESETS[1]?.source ?? PINE_PRESETS[0]!.source;

  const buildGatePass = (mode: GatePassMode, addr: string): GatePass | null => {
    if (mode === "missing") return null;
    const base = signedGatePasses[addr];
    if (mode === "valid" && base) {
      return base;
    }
    const now = Date.now();
    const expired = mode === "expired";
    return {
      id: base?.id ?? `gp_workbench_${addr.slice(0, 6)}`,
      scriptSha256: mode === "tampered" ? "0".repeat(64) : validScriptSha256,
      poolAddress: addr,
      thresholdsFingerprint,
      issuedAt: new Date(expired ? now - 48 * 3600_000 : now - 60_000).toISOString(),
      expiresAt: new Date(expired ? now - 24 * 3600_000 : now + 24 * 3600_000).toISOString(),
      status: "ACTIVE",
      signature: base?.signature ?? "0".repeat(64),
    };
  };

  const runCheck = async (overrides?: Partial<(typeof SCENARIOS)[number]>) => {
    const nextNotional = overrides?.notionalUsd ?? notionalUsd;
    const nextBasis = overrides?.basisBps ?? basisBps;
    const nextTvl = overrides?.tvlUsd ?? tvlUsd;
    const nextLoss = overrides?.dailyLossUsd ?? dailyLossUsd;
    const nextGate = overrides?.gateMode ?? gateMode;

    setRunning(true);
    try {
      const res = await fetch("/api/firewall/check", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          source: guardedSource,
          poolAddress,
          thresholdsFingerprint,
          gatePass: buildGatePass(nextGate, poolAddress),
          notionalUsd: nextNotional,
          basisBpsOverride: nextBasis,
          dailyLossOverride: nextLoss,
          poolLiquidityOverride: nextTvl,
        }),
      });
      const json = (await res.json()) as {
        decision: FirewallDecision;
        memoJson: string | null;
        memoBytes: number;
      };
      setLatestDecision(json.decision);
      setLatestMemo(
        json.memoJson ? { json: json.memoJson, bytes: json.memoBytes } : null
      );

      const entry: FirewallAuditEntry = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        timeUtc: new Date().toISOString().slice(11, 19),
        ticker: selectedPool.ticker,
        notionalUsd: nextNotional,
        basisBps: nextBasis,
        tvlUsd: nextTvl,
        allowed: json.decision.allowed,
        reason: json.decision.allowed
          ? "ALLOWED"
          : json.decision.reason ?? "FIREWALL_BLOCK",
        memoBytes: json.memoBytes,
      };
      setAuditLog((prev) => [entry, ...prev]);
      setLogPage(1);
    } finally {
      setRunning(false);
    }
  };

  const applyScenario = (sc: (typeof SCENARIOS)[number]) => {
    playTabTick();
    setNotionalUsd(sc.notionalUsd);
    setBasisBps(sc.basisBps);
    setTvlUsd(sc.tvlUsd);
    setDailyLossUsd(sc.dailyLossUsd);
    setGateMode(sc.gateMode);
    void runCheck(sc);
  };

  const pageSize = 10;
  const visibleLog = auditLog.slice((logPage - 1) * pageSize, logPage * pageSize);

  return (
    <div className="space-y-5">
      {/* 1-Click Scenario Presets */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-muted">
          Quick Scenarios:
        </span>
        {SCENARIOS.map((sc) => (
          <button
            key={sc.label}
            type="button"
            disabled={running}
            onClick={() => applyScenario(sc)}
            className="rounded-full border border-line bg-surface-2 px-3 py-1 text-xs font-medium text-fg transition-colors hover:border-accent/60 hover:bg-surface disabled:opacity-50"
          >
            {sc.label}
          </button>
        ))}
      </div>

      {/* Interactive Policy Controls */}
      <div className="grid gap-4 md:grid-cols-2">
        <div className="space-y-3 rounded-control border border-line bg-bg-soft p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-fg">Target Pool &amp; Gate Pass</span>
          </div>
          <MorphSelect
            label="Allowlisted Pool"
            value={poolAddress}
            onValueChange={setPoolAddress}
            options={pools.map((p) => ({
              value: p.poolAddress,
              label: `${p.ticker} · ${p.pairLabel}`,
              badge: p.tier === "primary" ? "Primary" : "Secondary",
            }))}
            className="w-full"
          />

          <div className="space-y-1.5">
            <span className="block text-[11px] font-medium uppercase tracking-wider text-muted">
              GATE_PASS Binding State
            </span>
            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
              {(
                [
                  { id: "valid", label: "Valid 24h" },
                  { id: "missing", label: "Missing" },
                  { id: "expired", label: "Expired" },
                  { id: "tampered", label: "Edited SHA" },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    playTabTick();
                    setGateMode(opt.id);
                  }}
                  className={`rounded-control border px-2 py-1.5 text-[11px] font-medium transition-colors ${
                    gateMode === opt.id
                      ? "border-accent bg-accent text-accent-ink"
                      : "border-line bg-surface text-muted hover:text-fg"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Quantitative Levers */}
        <div className="space-y-3 rounded-control border border-line bg-bg-soft p-4">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-fg">
            <SlidersHorizontal className="size-3.5 text-accent" />
            Live Market &amp; Risk Levers
          </div>

          <div className="space-y-2.5 text-xs">
            <div>
              <div className="mb-1 flex justify-between font-mono">
                <span className="text-muted">Order Notional (cap $500)</span>
                <span className={notionalUsd > 500 ? "text-danger font-semibold" : "text-fg"}>
                  ${notionalUsd.toLocaleString()}
                </span>
              </div>
              <SteppedRangeSlider
                label="Order Notional (USD)"
                min={50}
                max={1500}
                step={25}
                tickCount={7}
                tone={notionalUsd > 500 ? "danger" : "accent"}
                value={notionalUsd}
                onChange={setNotionalUsd}
                formatValue={(v) => `$${v.toLocaleString()}`}
              />
            </div>

            <div>
              <div className="mb-1 flex justify-between font-mono">
                <span className="text-muted">Live Basis Spread (cap ±75 bps)</span>
                <span className={Math.abs(basisBps) > 75 ? "text-danger font-semibold" : "text-fg"}>
                  {basisBps >= 0 ? "+" : ""}
                  {basisBps} bps
                </span>
              </div>
              <SteppedRangeSlider
                label="Live Basis Spread (bps)"
                min={-180}
                max={180}
                step={2}
                tickCount={9}
                tone={Math.abs(basisBps) > 75 ? "danger" : "accent"}
                value={basisBps}
                onChange={setBasisBps}
                formatValue={(v) => `${v >= 0 ? "+" : ""}${v} bps`}
              />
            </div>

            <div>
              <div className="mb-1 flex justify-between font-mono">
                <span className="text-muted">Pool CLMM TVL (floor $250K)</span>
                <span className={tvlUsd < 250_000 ? "text-danger font-semibold" : "text-fg"}>
                  ${(tvlUsd / 1000).toFixed(0)}K
                </span>
              </div>
              <SteppedRangeSlider
                label="Pool CLMM TVL (USD)"
                min={50_000}
                max={3_000_000}
                step={25_000}
                tickCount={7}
                tone={tvlUsd < 250_000 ? "danger" : "accent"}
                value={tvlUsd}
                onChange={setTvlUsd}
                formatValue={(v) => `$${(v / 1000).toFixed(0)}K`}
              />
            </div>

            <div>
              <div className="mb-1 flex justify-between font-mono">
                <span className="text-muted">Daily Realized Loss (kill-switch $250)</span>
                <span className={dailyLossUsd >= 250 ? "text-danger font-semibold" : "text-fg"}>
                  ${dailyLossUsd}
                </span>
              </div>
              <SteppedRangeSlider
                label="Daily Realized Loss (USD)"
                min={0}
                max={400}
                step={10}
                tickCount={9}
                tone={dailyLossUsd >= 250 ? "danger" : "accent"}
                value={dailyLossUsd}
                onChange={setDailyLossUsd}
                formatValue={(v) => `$${v}`}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Execute Check Button */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          disabled={running}
          onClick={() => {
            playTabTick();
            void runCheck();
          }}
          className="inline-flex h-9 items-center gap-2 rounded-control bg-accent px-4 text-xs font-semibold text-accent-ink transition-colors hover:bg-accent-hover disabled:opacity-50"
        >
          <Play className="size-3.5" />
          {running ? "Evaluating Risk Firewall..." : "Run Live Firewall Check"}
        </button>

        {auditLog.length > 0 && (
          <button
            type="button"
            onClick={() => {
              playTabTick();
              setAuditLog([]);
              setLogPage(1);
            }}
            className="inline-flex h-8 items-center gap-1.5 rounded-control border border-line bg-surface-2 px-3 text-xs text-muted transition-colors hover:text-fg"
          >
            <Trash2 className="size-3.5" />
            Clear Audit Log
          </button>
        )}
      </div>

      {/* Live Decision Output + SPL Memo v2 Inspector */}
      {latestDecision && (
        <div
          className={`space-y-3 rounded-control border p-4 ${
            latestDecision.allowed
              ? "border-success/35 bg-success-bg/40"
              : "border-danger/35 bg-danger-bg/40"
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-semibold">
              {latestDecision.allowed ? (
                <>
                  <ShieldCheck className="size-4 text-success" />
                  <span className="text-success">FIREWALL ALLOW — Quote Unlocked</span>
                </>
              ) : (
                <>
                  <ShieldAlert className="size-4 text-danger" />
                  <span className="text-danger">
                    FIREWALL BLOCK — {latestDecision.reason}
                  </span>
                </>
              )}
            </div>
            {latestMemo && (
              <span className="rounded-full border border-line bg-surface px-2.5 py-0.5 font-mono text-[11px] text-fg">
                SPL Memo v2 · {latestMemo.bytes} / 566 bytes
              </span>
            )}
          </div>

          {latestDecision.detail && (
            <p className="text-xs text-fg">{latestDecision.detail}</p>
          )}

          {latestMemo && (
            <pre className="overflow-x-auto rounded-control border border-line bg-bg p-3 font-mono text-[11px] text-fg">
              {latestMemo.json}
            </pre>
          )}
        </div>
      )}

      {/* Paginated Live Evaluation & Blocked-Trade Audit Log (<= 10 rows/page) */}
      <div className="space-y-3 rounded-control border border-line bg-bg-soft p-4">
        <div className="flex items-center justify-between">
          <div className="text-xs font-semibold text-fg">
            Live Evaluation &amp; Blocked-Trade Audit Log
          </div>
          <span className="font-mono text-[11px] text-muted">
            {auditLog.length} check{auditLog.length === 1 ? "" : "s"}
          </span>
        </div>

        {auditLog.length === 0 ? (
          <div className="py-5 text-center text-xs text-muted">
            Pull any lever above or click a Quick Scenario to test the live server-side Risk Firewall.
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left font-mono text-xs">
                <thead className="border-b border-line text-[10px] uppercase tracking-wider text-muted">
                  <tr>
                    <th className="py-2 pr-3">UTC</th>
                    <th className="px-3 py-2">Pool</th>
                    <th className="px-3 py-2 text-right">Notional</th>
                    <th className="px-3 py-2 text-right">Basis</th>
                    <th className="px-3 py-2 text-right">TVL</th>
                    <th className="py-2 pl-3 text-right">Verdict</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {visibleLog.map((row) => (
                    <tr key={row.id} className="hover:bg-surface-2/50">
                      <td className="py-2 pr-3 text-muted">{row.timeUtc}</td>
                      <td className="px-3 py-2 font-semibold text-fg">{row.ticker}</td>
                      <td className="px-3 py-2 text-right text-fg tabular-nums">
                        ${row.notionalUsd.toLocaleString()}
                      </td>
                      <td className="px-3 py-2 text-right text-fg tabular-nums">
                        {row.basisBps >= 0 ? "+" : ""}
                        {row.basisBps} bps
                      </td>
                      <td className="px-3 py-2 text-right text-muted tabular-nums">
                        ${(row.tvlUsd / 1000).toFixed(0)}K
                      </td>
                      <td className="py-2 pl-3 text-right">
                        <span
                          className={`inline-flex whitespace-nowrap rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                            row.allowed
                              ? "bg-success-bg text-success"
                              : "bg-danger-bg text-danger"
                          }`}
                        >
                          {row.reason}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {auditLog.length > pageSize && (
              <MotionPagination
                page={logPage}
                totalItems={auditLog.length}
                pageSize={pageSize}
                onPageChange={setLogPage}
              />
            )}
          </>
        )}
      </div>
    </div>
  );
}
