"use client";

import { Fragment, useState } from "react";
import { ChevronRight, Play, ShieldAlert, ShieldCheck, SlidersHorizontal, Trash2 } from "lucide-react";
import type { FirewallDecision, GatePass, XStockPoolConfig } from "@temper/core";
import { PINE_PRESETS } from "@temper/core/pine";
import { formatFirewallReason } from "@/lib/ui-labels";
import { AgentProgress } from "@/components/motion/agent-progress";
import { MorphSelect } from "@/components/motion/morph-select";
import { MotionPagination } from "@/components/motion/pagination";
import { SteppedRangeSlider } from "@/components/motion/stepped-range-slider";
import { playTabTick } from "@/lib/sound";
import { useLocalStorageState } from "@/lib/use-local-state";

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
  details: Array<{ label: string; detail: string }>;
  violationCount: number;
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
    label: "Edited Script SHA",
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
  signedExpiredGatePasses,
  signedEditedShaGatePasses,
}: {
  pools: XStockPoolConfig[];
  validScriptSha256: string;
  thresholdsFingerprint: string;
  signedGatePasses: Record<string, GatePass>;
  signedExpiredGatePasses: Record<string, GatePass>;
  signedEditedShaGatePasses: Record<string, GatePass>;
}) {
  const [poolAddress, setPoolAddress] = useLocalStorageState<string>(
    "temper:ui:firewall:pool",
    pools[0]!.poolAddress,
    (v): v is string => typeof v === "string" && pools.some((p) => p.poolAddress === v)
  );
  const [notionalUsd, setNotionalUsd] = useLocalStorageState<number>(
    "temper:ui:firewall:notionalUsd",
    250,
    (v): v is number => typeof v === "number" && Number.isFinite(v)
  );
  const [basisBps, setBasisBps] = useLocalStorageState<number>(
    "temper:ui:firewall:basisBps",
    14,
    (v): v is number => typeof v === "number" && Number.isFinite(v)
  );
  const [tvlUsd, setTvlUsd] = useLocalStorageState<number>(
    "temper:ui:firewall:tvlUsd",
    1_800_000,
    (v): v is number => typeof v === "number" && Number.isFinite(v)
  );
  const [dailyLossUsd, setDailyLossUsd] = useLocalStorageState<number>(
    "temper:ui:firewall:dailyLossUsd",
    0,
    (v): v is number => typeof v === "number" && Number.isFinite(v)
  );
  const [gateMode, setGateMode] = useLocalStorageState<GatePassMode>(
    "temper:ui:firewall:gateMode",
    "valid",
    (v): v is GatePassMode =>
      v === "valid" || v === "missing" || v === "expired" || v === "tampered"
  );

  const [running, setRunning] = useState(false);
  const [latestDecision, setLatestDecision] = useState<FirewallDecision | null>(null);
  const [latestMemo, setLatestMemo] = useState<{ json: string; bytes: number } | null>(null);
  const [auditLog, setAuditLog] = useState<FirewallAuditEntry[]>([]);
  const [logPage, setLogPage] = useState(1);
  const [expandedLogId, setExpandedLogId] = useState<string | null>(null);

  const selectedPool = pools.find((p) => p.poolAddress === poolAddress) ?? pools[0]!;
  const guardedSource = PINE_PRESETS[1]?.source ?? PINE_PRESETS[0]!.source;

  const buildGatePass = (mode: GatePassMode, addr: string): GatePass | null => {
    if (mode === "missing") return null;
    if (mode === "valid" && signedGatePasses[addr]) return signedGatePasses[addr]!;
    if (mode === "expired" && signedExpiredGatePasses[addr]) {
      return signedExpiredGatePasses[addr]!;
    }
    if (mode === "tampered" && signedEditedShaGatePasses[addr]) {
      return signedEditedShaGatePasses[addr]!;
    }
    const base = signedGatePasses[addr];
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

      const violations = json.decision.violations ?? [];
      const detailItems: Array<{ label: string; detail: string }> = json.decision.allowed
        ? [
            {
              label: "Policy Check Passed",
              detail:
                json.memoBytes > 0
                  ? `All pre-trade policy invariants cleared. Compact SPL Memo v2 receipt (${json.memoBytes} bytes) ready.`
                  : "All pre-trade policy invariants cleared.",
            },
          ]
        : violations.length > 0
        ? violations.map((v) => ({
            label: formatFirewallReason(v.reason),
            detail: v.detail,
          }))
        : [
            {
              label: formatFirewallReason(json.decision.reason),
              detail: json.decision.detail ?? "Blocked by Risk Firewall.",
            },
          ];

      const blockedCount = Math.max(1, detailItems.length);
      const reasonSummary = json.decision.allowed
        ? "Allowed"
        : blockedCount === 1
        ? "1 check blocked"
        : `${blockedCount} checks blocked`;

      const entry: FirewallAuditEntry = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        timeUtc: new Date().toLocaleTimeString("en-US", {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
          hour12: false,
          timeZone: "UTC",
        }),
        ticker: selectedPool.ticker,
        notionalUsd: nextNotional,
        basisBps: nextBasis,
        tvlUsd: nextTvl,
        allowed: json.decision.allowed,
        reason: reasonSummary,
        details: detailItems,
        violationCount: blockedCount,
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

  const violations =
    latestDecision && !latestDecision.allowed
      ? latestDecision.violations && latestDecision.violations.length > 0
        ? latestDecision.violations
        : [
            {
              reason: latestDecision.reason ?? "GATE_PASS_MISSING",
              detail: latestDecision.detail ?? "Blocked by Risk Firewall.",
            },
          ]
      : [];

  return (
    <div className="space-y-4">
      {/* 1-Click Scenario Presets + Run Action */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-col gap-2 lg:flex-row lg:flex-wrap lg:items-center">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-muted">
            Quick Scenarios
          </span>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:flex lg:flex-wrap lg:items-center">
            {SCENARIOS.map((sc, idx) => (
              <button
                key={sc.label}
                type="button"
                disabled={running}
                onClick={() => applyScenario(sc)}
                className={`flex items-center justify-center rounded-full border border-line bg-surface-2 px-3 py-1.5 text-center text-xs font-medium text-fg transition-colors hover:border-accent/60 hover:bg-surface disabled:opacity-50 lg:py-1 ${
                  idx === 0 ? "col-span-2 sm:col-span-1" : ""
                }`}
              >
                <span className="truncate">{sc.label}</span>
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          disabled={running}
          onClick={() => {
            playTabTick();
            void runCheck();
          }}
          className="inline-flex h-9 w-full shrink-0 items-center justify-center gap-2 rounded-control bg-accent px-4 text-xs font-semibold text-accent-ink transition-colors hover:bg-accent-hover disabled:opacity-50 lg:w-auto"
        >
          <Play className="size-3.5" />
          Run Live Firewall Check
        </button>
      </div>

      {/* Fixed-Height Verdict Box Right Below Quick Scenarios (Zero Vertical Layout Shift) */}
      <div
        className={`flex h-[156px] flex-col justify-between overflow-y-auto rounded-control border p-3.5 transition-colors ${
          running || !latestDecision
            ? "border-line bg-bg-soft"
            : latestDecision.allowed
            ? "border-success/35 bg-success-bg/40"
            : "border-danger/35 bg-danger-bg/40"
        }`}
      >
        {running ? (
          <div className="flex h-full items-center justify-center">
            <AgentProgress label="Evaluating Risk Firewall" compact />
          </div>
        ) : !latestDecision ? (
          <div className="flex h-full flex-col items-center justify-center text-center">
            <div className="text-xs font-semibold text-fg">
              Ready to Evaluate Pre-Trade Policy
            </div>
            <p className="mt-1 max-w-xl text-xs font-caption text-muted">
              Click any Quick Scenario or adjust the levers below and run a live check. Every violated rule chains into this verdict panel.
            </p>
          </div>
        ) : latestDecision.allowed ? (
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-success">
                <ShieldCheck className="size-4 shrink-0" />
                <span>Firewall Allowed — Quote Unlocked</span>
              </div>
              {latestMemo ? (
                <span className="rounded-full border border-line bg-surface px-2.5 py-0.5 text-[11px] text-fg">
                  SPL Memo v2 · {latestMemo.bytes} / 566 bytes
                </span>
              ) : null}
            </div>
            <p className="text-xs text-fg">
              All 6 pre-trade policy checks passed (Gate Pass binding, equity allowlist, daily kill-switch, notional cap, pool depth, and basis spread).
            </p>
            {latestMemo ? (
              <pre className="overflow-x-auto rounded border border-line bg-bg px-2.5 py-1.5 text-[11px] text-fg">
                {latestMemo.json}
              </pre>
            ) : null}
          </div>
        ) : (
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-danger">
                <ShieldAlert className="size-4 shrink-0" />
                <span>
                  {violations.length > 1
                    ? `Firewall Block — ${violations.length} Policy Violations Triggered`
                    : `Firewall Block — ${formatFirewallReason(violations[0]!.reason)}`}
                </span>
              </div>
            </div>
            <ul className="space-y-1 text-xs text-fg">
              {violations.map((v, idx) => (
                <li key={`${v.reason}-${idx}`} className="flex items-start gap-2">
                  <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-danger" />
                  <span>
                    <strong className="font-semibold text-danger">
                      {formatFirewallReason(v.reason)}:
                    </strong>{" "}
                    {v.detail}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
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
              badge: p.issuer ?? "xStocks",
            }))}
            className="w-full"
          />

          <div className="space-y-1.5">
            <span className="block text-[11px] font-medium uppercase tracking-wider text-muted">
              Gate Pass Binding State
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
              <div className="mb-1 flex justify-between">
                <span className="text-muted">Order Notional (cap $500)</span>
                <span className={notionalUsd > 500 ? "font-semibold text-danger" : "text-fg"}>
                  ${notionalUsd.toLocaleString()}
                </span>
              </div>
              <SteppedRangeSlider
                label="Order Notional (USD)"
                min={50}
                max={1500}
                step={50}
                tone={notionalUsd > 500 ? "danger" : "accent"}
                value={notionalUsd}
                onChange={setNotionalUsd}
                formatValue={(v) => `$${v.toLocaleString()}`}
              />
            </div>

            <div>
              <div className="mb-1 flex justify-between">
                <span className="text-muted">Live Basis Spread (cap ±75 bps)</span>
                <span className={Math.abs(basisBps) > 75 ? "font-semibold text-danger" : "text-fg"}>
                  {basisBps >= 0 ? "+" : ""}
                  {basisBps} bps
                </span>
              </div>
              <SteppedRangeSlider
                label="Live Basis Spread (bps)"
                min={-180}
                max={180}
                step={10}
                tone={Math.abs(basisBps) > 75 ? "danger" : "accent"}
                value={basisBps}
                onChange={setBasisBps}
                formatValue={(v) => `${v >= 0 ? "+" : ""}${v} bps`}
              />
            </div>

            <div>
              <div className="mb-1 flex justify-between">
                <span className="text-muted">Pool CLMM TVL (floor $250K)</span>
                <span className={tvlUsd < 250_000 ? "font-semibold text-danger" : "text-fg"}>
                  ${(tvlUsd / 1000).toFixed(0)}K
                </span>
              </div>
              <SteppedRangeSlider
                label="Pool CLMM TVL (USD)"
                min={50_000}
                max={3_000_000}
                step={100_000}
                tone={tvlUsd < 250_000 ? "danger" : "accent"}
                value={tvlUsd}
                onChange={setTvlUsd}
                formatValue={(v) => `$${(v / 1000).toFixed(0)}K`}
              />
            </div>

            <div>
              <div className="mb-1 flex justify-between">
                <span className="text-muted">Daily Realized Loss (kill-switch $250)</span>
                <span className={dailyLossUsd >= 250 ? "font-semibold text-danger" : "text-fg"}>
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

      {/* Paginated Live Evaluation & Blocked-Trade Audit Log (<= 10 rows/page) */}
      <div className="space-y-3 rounded-control border border-line bg-bg-soft p-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="text-xs font-semibold text-fg">
              Live Evaluation &amp; Blocked-Trade Audit Log
            </div>
            <span className="text-[11px] font-caption text-muted">
              {auditLog.length} check{auditLog.length === 1 ? "" : "s"}
            </span>
          </div>
          {auditLog.length > 0 ? (
            <button
              type="button"
              onClick={() => {
                playTabTick();
                setAuditLog([]);
                setLogPage(1);
              }}
              className="inline-flex h-7 items-center gap-1.5 rounded-control border border-line bg-surface-2 px-2.5 text-[11px] text-muted transition-colors hover:text-fg"
            >
              <Trash2 className="size-3" />
              Clear Log
            </button>
          ) : null}
        </div>

        {auditLog.length === 0 ? (
          <div className="py-5 text-center text-xs font-caption text-muted">
            Pull any lever above or click a Quick Scenario to test the live server-side Risk Firewall.
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-line text-[10px] uppercase tracking-wider text-muted">
                  <tr>
                    <th className="w-7 py-2 pr-1" aria-label="Expand row" />
                    <th className="whitespace-nowrap py-2 pr-3">UTC</th>
                    <th className="whitespace-nowrap px-3 py-2">Pool</th>
                    <th className="whitespace-nowrap px-3 py-2 text-right">Notional</th>
                    <th className="whitespace-nowrap px-3 py-2 text-right">Basis</th>
                    <th className="whitespace-nowrap px-3 py-2 text-right">TVL</th>
                    <th className="whitespace-nowrap py-2 pl-3 text-right">Verdict</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {visibleLog.map((row) => {
                    const isExpanded = expandedLogId === row.id;
                    return (
                      <Fragment key={row.id}>
                        <tr
                          role="button"
                          tabIndex={0}
                          aria-expanded={isExpanded}
                          onClick={() => {
                            playTabTick();
                            setExpandedLogId((prev) => (prev === row.id ? null : row.id));
                          }}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              playTabTick();
                              setExpandedLogId((prev) => (prev === row.id ? null : row.id));
                            }
                          }}
                          className="cursor-pointer transition-colors hover:bg-surface/60"
                        >
                          <td className="py-2.5 pr-1 text-muted">
                            <ChevronRight
                              className={`size-3.5 transition-transform duration-150 ${
                                isExpanded ? "rotate-90 text-fg" : ""
                              }`}
                              aria-hidden="true"
                            />
                          </td>
                          <td className="whitespace-nowrap py-2.5 pr-3 tabular-nums text-muted">
                            {row.timeUtc}
                          </td>
                          <td className="whitespace-nowrap px-3 py-2.5 font-semibold text-fg">
                            {row.ticker}
                          </td>
                          <td className="whitespace-nowrap px-3 py-2.5 text-right tabular-nums text-fg">
                            ${row.notionalUsd.toLocaleString()}
                          </td>
                          <td className="whitespace-nowrap px-3 py-2.5 text-right tabular-nums text-fg">
                            {row.basisBps >= 0 ? "+" : ""}
                            {row.basisBps} bps
                          </td>
                          <td className="whitespace-nowrap px-3 py-2.5 text-right tabular-nums text-muted">
                            ${(row.tvlUsd / 1000).toFixed(0)}K
                          </td>
                          <td className="whitespace-nowrap py-2.5 pl-3 text-right">
                            <span
                              className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${
                                row.allowed
                                  ? "bg-success-bg text-success"
                                  : "bg-danger-bg text-danger"
                              }`}
                            >
                              {row.reason}
                            </span>
                          </td>
                        </tr>
                        {isExpanded ? (
                          <tr className="bg-surface/40">
                            <td colSpan={7} className="px-4 py-3">
                              <ul className="space-y-1.5 text-xs">
                                {row.details.map((item, idx) => (
                                  <li
                                    key={`${row.id}-detail-${idx}`}
                                    className="flex items-start gap-2"
                                  >
                                    <span
                                      className={`mt-1.5 size-1.5 shrink-0 rounded-full ${
                                        row.allowed ? "bg-success" : "bg-danger"
                                      }`}
                                      aria-hidden="true"
                                    />
                                    <span className="leading-relaxed text-fg">
                                      <strong className={row.allowed ? "text-success" : "text-danger"}>
                                        {item.label}:
                                      </strong>{" "}
                                      <span className="text-muted">{item.detail}</span>
                                    </span>
                                  </li>
                                ))}
                              </ul>
                            </td>
                          </tr>
                        ) : null}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {auditLog.length > pageSize ? (
              <MotionPagination
                page={logPage}
                totalItems={auditLog.length}
                pageSize={pageSize}
                onPageChange={setLogPage}
              />
            ) : null}
          </>
        )}
      </div>
    </div>
  );
}
