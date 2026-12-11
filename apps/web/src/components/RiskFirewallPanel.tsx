"use client";
import { formatFirewallReason } from "@/lib/ui-labels";

import { useState } from "react";
import { MotionPagination } from "./motion/pagination";
import type {
  BlockedTradeRecord,
  FirewallDecision,
  GateEvaluationResult,
} from "@temper/core";

interface RiskFirewallPanelProps {
  source: string;
  poolAddress: string;
  gateEval: GateEvaluationResult | null;
  scriptEditedSincePass: boolean;
}

export function RiskFirewallPanel({
  source,
  poolAddress,
  gateEval,
  scriptEditedSincePass,
}: RiskFirewallPanelProps) {
  const [notionalUsd, setNotionalUsd] = useState(250);
  const [checking, setChecking] = useState(false);
  const [lastDecision, setLastDecision] = useState<FirewallDecision | null>(null);
  const [memoPreview, setMemoPreview] = useState<{ json: string; bytes: number } | null>(null);
  const [blockedLog, setBlockedLog] = useState<BlockedTradeRecord[]>([]);
  const [logPage, setLogPage] = useState(1);

  const runFirewallCheck = async (overrides?: {
    basisBpsOverride?: number;
    dailyLossOverride?: number;
  }) => {
    setChecking(true);
    try {
      const res = await fetch("/api/firewall/check", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          source,
          poolAddress,
          thresholdsFingerprint: gateEval?.thresholdsFingerprint ?? "unverified",
          gatePass: gateEval?.gatePass ?? null,
          notionalUsd,
          basisBpsOverride: overrides?.basisBpsOverride,
          dailyLossOverride: overrides?.dailyLossOverride,
        }),
      });
      const json = (await res.json()) as {
        decision: FirewallDecision;
        memoJson: string | null;
        memoBytes: number;
      };
      setLastDecision(json.decision);
      if (json.memoJson) {
        setMemoPreview({ json: json.memoJson, bytes: json.memoBytes });
      } else {
        setMemoPreview(null);
      }
      if (!json.decision.allowed && json.decision.blockedRecord) {
        setBlockedLog((prev) => [json.decision.blockedRecord!, ...prev].slice(0, 8));
      }
    } finally {
      setChecking(false);
    }
  };

  const gateReady = Boolean(gateEval?.passed && gateEval.gatePass && !scriptEditedSincePass);

  return (
    <div className="rounded-xl border border-line bg-surface p-4">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-line pb-3">
        <div>
          <div className="flex items-center gap-2.5">
            <h3 className="text-sm font-semibold text-fg">
              24/7 Pre-Trade Risk Firewall &amp; Solana Memo Receipt
            </h3>
            <span
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                gateReady
                  ? "border border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                  : "border border-amber-500/40 bg-amber-500/15 text-amber-300"
              }`}
            >
              {gateReady ? "Firewall Armed (Gate Pass Valid)" : "Firewall Locked (No Gate Pass)"}
            </span>
          </div>
          <p className="mt-1 text-xs text-muted">
            Enforces Gate Pass verification, ±75 bps basis cap, $250K liquidity floor, notional cap, daily kill-switch &amp; allowlisted equity mints.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="number"
            min={2}
            max={2000}
            value={notionalUsd}
            onChange={(e) => setNotionalUsd(Math.max(2, Number(e.target.value) || 250))}
            className="w-24 rounded border border-line bg-bg px-2.5 py-1.5 text-xs text-fg"
            aria-label="Order Notional USD"
          />
          <button
            type="button"
            disabled={checking}
            onClick={() => runFirewallCheck()}
            className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-fg transition hover:bg-emerald-500 disabled:opacity-50"
          >
            Test Trade Signal
          </button>
          <button
            type="button"
            disabled={checking}
            onClick={() => runFirewallCheck({ basisBpsOverride: 140 })}
            className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-1.5 text-xs font-semibold text-rose-300 transition hover:bg-rose-500/20 disabled:opacity-50"
          >
            Simulate +140 bps Spike
          </button>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {/* Decision & Memo Preview */}
        <div className="space-y-3">
          {!lastDecision ? (
            <div className="rounded-lg border border-line bg-surface-2/60 p-3 text-xs text-muted">
              Run <strong>Test Trade Signal</strong> or <strong>Simulate +140 bps Spike</strong> to inspect Risk Firewall enforcement and the Solana Memo Program receipt.
            </div>
          ) : lastDecision.allowed ? (
            <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs">
              <div className="font-semibold text-emerald-300">
                ALLOWED — Jupiter Swap + Solana Memo Ready
              </div>
              {lastDecision.twapPlan && (
                <div className="mt-1 text-fg">
                  Routing: {lastDecision.twapPlan.sliceCount} slice(s) × $
                  {lastDecision.twapPlan.sliceUsd} ({lastDecision.twapPlan.slicedImpactBps} bps est. impact)
                </div>
              )}
              {memoPreview && (
                <div className="mt-2">
                  <div className="text-[11px] font-medium text-fg">
                    SPL Memo v2 Payload ({memoPreview.bytes} / 566 bytes):
                  </div>
                  <pre className="mt-1 overflow-x-auto rounded bg-bg p-2 text-[11px] text-sky-300">
                    {memoPreview.json}
                  </pre>
                </div>
              )}
            </div>
          ) : (
            <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-xs">
              <div className="font-semibold text-rose-300">
                Blocked · {formatFirewallReason(lastDecision.reason)}
              </div>
              <p className="mt-1 text-fg">{lastDecision.detail}</p>
            </div>
          )}
        </div>

        {/* Blocked-Trade Audit Log */}
        <div className="rounded-lg border border-line bg-surface-2/60 p-3">
          <div className="mb-2 flex items-center justify-between text-xs">
            <span className="font-semibold text-fg">
              Blocked-Trade Audit Log ({blockedLog.length})
            </span>
            <span className="text-[11px] text-muted">Saved by Risk Firewall</span>
          </div>
          {blockedLog.length === 0 ? (
            <div className="text-xs text-muted">No blocked trades recorded in this session yet.</div>
          ) : (
            <div className="space-y-2">
              {blockedLog.slice((logPage - 1) * 5, logPage * 5).map((b) => (
                <div
                  key={b.id}
                  className="rounded border border-line bg-surface p-2 text-[11px]"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-danger">{formatFirewallReason(b.reason)}</span>
                    <span className="text-muted">
                      ${b.notionalUsd} · {b.basisBps.toFixed(1)} bps
                    </span>
                  </div>
                  <div className="mt-0.5 text-fg">{b.detail}</div>
                </div>
              ))}
              {blockedLog.length > 5 && (
                <MotionPagination
                  page={logPage}
                  totalItems={blockedLog.length}
                  pageSize={5}
                  onPageChange={setLogPage}
                />
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
