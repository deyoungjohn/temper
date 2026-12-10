"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  Activity,
  ArrowUpRight,
  BadgeCheck,
  Check,
  Copy,
  Play,
  ShieldAlert,
  Webhook,
} from "lucide-react";
import type {
  GateEvaluationResult,
  StrategyPassportRecord,
  WebhookEvaluationResult,
} from "@temper/core";

function formatTradingViewAlertJson(params: {
  ticker: string;
  poolAddress: string;
  timeframe: "15m" | "1h" | "1d";
  strategyName: string;
  scriptSha256: string;
  passportId: string;
  notionalUsd: number;
}): string {
  return JSON.stringify(
    {
      ticker: params.ticker,
      poolAddress: params.poolAddress,
      action: "{{strategy.order.action}}",
      price: "{{close}}",
      notionalUsd: params.notionalUsd,
      timeframe: params.timeframe,
      strategyName: params.strategyName,
      scriptSha256: params.scriptSha256,
      passportId: params.passportId,
      timestampIso: "{{timenow}}",
    },
    null,
    2
  );
}
import { MotionPagination } from "./motion/pagination";
import { playTabTick } from "@/lib/sound";

interface ShadowWebhookPanelProps {
  ticker: string;
  poolAddress: string;
  timeframe: "15m" | "1h" | "1d";
  strategyName: string;
  latestPriceUsd: number;
  basisBps: number;
  gateEval: GateEvaluationResult | null;
  scriptEditedSincePass: boolean;
}

export function ShadowWebhookPanel({
  ticker,
  poolAddress,
  timeframe,
  strategyName,
  latestPriceUsd,
  basisBps,
  gateEval,
  scriptEditedSincePass,
}: ShadowWebhookPanelProps) {
  const [simulating, setSimulating] = useState(false);
  const [minting, setMinting] = useState(false);
  const [mintedPassport, setMintedPassport] = useState<StrategyPassportRecord | null>(null);
  const [events, setEvents] = useState<WebhookEvaluationResult[]>([]);
  const [logPage, setLogPage] = useState(1);
  const [copiedTpl, setCopiedTpl] = useState(false);

  const alertTemplate = useMemo(
    () =>
      formatTradingViewAlertJson({
        ticker,
        poolAddress,
        timeframe,
        strategyName,
        scriptSha256: gateEval?.scriptSha256 ?? "run-pre-flight-gate-to-bind-sha256",
        passportId: mintedPassport?.id ?? "nvda-us-session-v1",
        notionalUsd: 250,
      }),
    [ticker, poolAddress, timeframe, strategyName, gateEval?.scriptSha256, mintedPassport?.id]
  );

  const latestEvent = events[0] ?? null;

  const triggerSimulatedAlert = async (overrides?: { basisBpsOverride?: number }) => {
    setSimulating(true);
    playTabTick();
    try {
      const res = await fetch("/api/webhook/tv", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          ticker,
          poolAddress,
          action: "buy",
          price: latestPriceUsd > 0 ? latestPriceUsd : 133.5,
          notionalUsd: 250,
          timeframe,
          strategyName,
          passportId: mintedPassport?.id ?? "nvda-us-session-v1",
          basisBpsOverride: overrides?.basisBpsOverride,
          simulated: true,
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as WebhookEvaluationResult;
        setEvents((prev) => [data, ...prev]);
        setLogPage(1);
      }
    } finally {
      setSimulating(false);
    }
  };

  const handleMintPassport = async () => {
    if (!gateEval || !gateEval.passed || scriptEditedSincePass) return;
    setMinting(true);
    playTabTick();
    try {
      const res = await fetch("/api/passports", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name: strategyName,
          timeframe,
          evaluation: gateEval,
          signalPriceUsd: latestPriceUsd > 0 ? latestPriceUsd : 133.5,
          basisBps,
        }),
      });
      if (res.ok) {
        const json = (await res.json()) as { passport: StrategyPassportRecord };
        setMintedPassport(json.passport);
      }
    } finally {
      setMinting(false);
    }
  };

  const copyTemplate = async () => {
    try {
      await navigator.clipboard.writeText(alertTemplate);
      playTabTick();
      setCopiedTpl(true);
      setTimeout(() => setCopiedTpl(false), 1600);
    } catch {
      // ignore clipboard errors
    }
  };

  const pageSize = 5;
  const pageRows = events.slice((logPage - 1) * pageSize, logPage * pageSize);

  return (
    <div className="space-y-4">
      {/* Top Action Bar: Simulate Live Bar / Alert + Mint Shareable Passport */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-control border border-line bg-bg-soft p-3.5">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-fg">
            <Webhook className="size-3.5 text-accent" />
            TradingView Webhook &amp; Parallel Shadow Mode
          </div>
          <p className="mt-0.5 text-[11px] text-muted">
            Zero TradingView API key required — test live alerts directly through{" "}
            <code className="font-mono text-fg">POST /api/webhook/tv</code> or paste the JSON below into TradingView Alerts.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={simulating}
            onClick={() => triggerSimulatedAlert()}
            className="inline-flex h-8 items-center gap-1.5 rounded-control bg-accent px-3 text-xs font-medium text-accent-ink transition-colors hover:bg-accent-hover disabled:opacity-50"
          >
            <Play className="size-3" />
            Simulate Live Alert (Clean)
          </button>
          <button
            type="button"
            disabled={simulating}
            onClick={() => triggerSimulatedAlert({ basisBpsOverride: 140 })}
            className="inline-flex h-8 items-center gap-1.5 rounded-control border border-danger/40 bg-danger-bg px-3 text-xs font-medium text-danger transition-opacity hover:opacity-90 disabled:opacity-50"
          >
            <ShieldAlert className="size-3" />
            Simulate +140 bps Breach
          </button>
          <button
            type="button"
            disabled={minting || !gateEval?.passed || scriptEditedSincePass}
            onClick={handleMintPassport}
            className="inline-flex h-8 items-center gap-1.5 rounded-control border border-line bg-surface px-3 text-xs font-medium text-fg transition-colors hover:bg-surface-2 disabled:opacity-45"
          >
            <BadgeCheck className="size-3.5 text-preview" />
            {minting ? "Minting..." : "Mint Shareable Passport"}
          </button>
        </div>
      </div>

      {/* Newly Minted or Default Shareable Passport Banner */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-control border border-preview/30 bg-preview-bg/40 px-4 py-2.5 text-xs">
        <div className="flex items-center gap-2">
          <BadgeCheck className="size-4 text-preview" />
          <span className="font-medium text-fg">
            {mintedPassport
              ? `Minted Passport: ${mintedPassport.id}`
              : "Live Public Passport & Solana Blink Ready:"}
          </span>
          <span className="font-mono text-[11px] text-muted">
            /passport/{mintedPassport?.id ?? "nvda-us-session-v1"}
          </span>
        </div>
        <div className="flex items-center gap-3">
          <Link
            href={`/passport/${mintedPassport?.id ?? "nvda-us-session-v1"}`}
            className="inline-flex items-center gap-1 font-medium text-link hover:underline"
          >
            Open Public Passport
            <ArrowUpRight className="size-3.5" />
          </Link>
          <Link
            href={`/api/actions/mirror/${mintedPassport?.id ?? "nvda-us-session-v1"}`}
            target="_blank"
            className="inline-flex items-center gap-1 font-mono text-[11px] text-muted hover:text-fg"
          >
            Blink JSON
            <ArrowUpRight className="size-3" />
          </Link>
        </div>
      </div>

      {/* 2-Column Split: 3-Way Shadow Reality Check (Left) + TradingView Alert Template (Right) */}
      <div className="grid gap-4 lg:grid-cols-12">
        <div className="space-y-3 rounded-control border border-line bg-bg-soft/60 p-4 lg:col-span-7">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-fg">
              <Activity className="size-3.5 text-success" />
              3-Way Shadow Reality Check
            </span>
            <span className="font-mono text-[11px] text-muted">
              Pine Bar-Close vs. CLMM Sim vs. Jupiter Fill
            </span>
          </div>

          {!latestEvent ? (
            <div className="rounded-control border border-line bg-surface p-5 text-center text-xs text-muted">
              Click <strong className="text-fg">Simulate Live Alert (Clean)</strong> or{" "}
              <strong className="text-fg">Simulate +140 bps Breach</strong> above to inspect
              3-way execution divergence and automatic calibration hints.
            </div>
          ) : (
            <div className="space-y-3">
              <div className="grid grid-cols-3 gap-2.5 text-xs">
                <div className="rounded-control border border-line bg-surface p-3">
                  <div className="text-[10px] uppercase text-muted">Pine Bar-Close</div>
                  <div className="mt-1 font-mono text-sm font-semibold text-fg tabular-nums">
                    ${latestEvent.shadow.pineBarClosePx.toFixed(2)}
                  </div>
                  <div className="mt-0.5 text-[10px] text-muted">Signal reference</div>
                </div>
                <div className="rounded-control border border-line bg-surface p-3">
                  <div className="text-[10px] uppercase text-muted">Simulated CLMM</div>
                  <div className="mt-1 font-mono text-sm font-semibold text-info tabular-nums">
                    ${latestEvent.shadow.simulatedClmmFillPx.toFixed(2)}
                  </div>
                  <div className="mt-0.5 font-mono text-[10px] text-muted">
                    {latestEvent.shadow.simVsSignalBps >= 0 ? "+" : ""}
                    {latestEvent.shadow.simVsSignalBps} bps
                  </div>
                </div>
                <div className="rounded-control border border-line bg-surface p-3">
                  <div className="text-[10px] uppercase text-muted">Actual Jupiter</div>
                  <div className="mt-1 font-mono text-sm font-semibold text-success tabular-nums">
                    ${latestEvent.shadow.actualJupiterFillPx.toFixed(2)}
                  </div>
                  <div className="mt-0.5 font-mono text-[10px] text-muted">
                    Diff: {latestEvent.shadow.avgPriceDiffBps >= 0 ? "+" : ""}
                    {latestEvent.shadow.avgPriceDiffBps} bps
                  </div>
                </div>
              </div>

              {/* Calibration Hints */}
              <div className="space-y-1.5">
                {latestEvent.shadow.hints.map((h) => (
                  <div
                    key={h.code}
                    className={`rounded-control border px-3 py-2 text-xs ${
                      h.severity === "OK"
                        ? "border-success/30 bg-success-bg/60"
                        : h.severity === "TUNE"
                        ? "border-warn/30 bg-warn-bg/60"
                        : "border-danger/30 bg-danger-bg/60"
                    }`}
                  >
                    <div className="font-mono text-[11px] font-semibold text-fg">
                      [{h.severity}] {h.code}
                    </div>
                    <div className="mt-0.5 text-fg">{h.message}</div>
                    <div className="mt-0.5 text-[11px] text-muted">{h.recommendation}</div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* 1-Click TradingView Alert Message Generator */}
        <div className="flex flex-col justify-between rounded-control border border-line bg-bg-soft/60 p-4 lg:col-span-5">
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-fg">
                TradingView <code>alert_message</code> JSON
              </span>
              <button
                type="button"
                onClick={copyTemplate}
                className="inline-flex h-7 items-center gap-1 rounded-[7px] border border-line bg-surface px-2 text-[11px] font-medium text-muted hover:text-fg"
              >
                {copiedTpl ? (
                  <>
                    <Check className="size-3 text-success" />
                    <span className="text-success">Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="size-3" />
                    <span>Copy JSON</span>
                  </>
                )}
              </button>
            </div>
            <pre className="mt-2.5 max-h-48 overflow-auto rounded-control border border-line bg-bg p-3 font-mono text-[11px] leading-5 text-fg">
              {alertTemplate}
            </pre>
          </div>
          <div className="mt-2.5 text-[11px] text-muted">
            Webhook URL: <code className="font-mono text-fg">/api/webhook/tv</code> · Optional{" "}
            <code className="font-mono text-fg">TEMPER_WEBHOOK_SECRET</code> env var.
          </div>
        </div>
      </div>

      {/* Paginated Webhook / Shadow Event Log (strictly <= 10 rows) */}
      {events.length > 0 && (
        <div className="space-y-3">
          <div className="overflow-x-auto rounded-control border border-line">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-line bg-bg-soft text-[11px] uppercase text-muted">
                <tr>
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2">Ticker</th>
                  <th className="px-3 py-2 text-right">Signal Px</th>
                  <th className="px-3 py-2 text-right">Sim vs Jup</th>
                  <th className="px-3 py-2 text-right">Basis</th>
                  <th className="px-3 py-2">Reason</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {pageRows.map((ev, idx) => (
                  <tr key={`${ev.receivedAtIso}-${idx}`} className="hover:bg-surface-2/60">
                    <td className="px-3 py-2">
                      <span
                        className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-semibold ${
                          ev.accepted
                            ? "bg-success-bg text-success"
                            : "bg-danger-bg text-danger"
                        }`}
                      >
                        {ev.accepted ? "ALLOW" : "BLOCK"}
                      </span>
                    </td>
                    <td className="px-3 py-2 font-mono font-medium text-fg">
                      {ev.ticker} ({ev.action.toUpperCase()})
                    </td>
                    <td className="px-3 py-2 text-right font-mono text-fg tabular-nums">
                      ${ev.signalPriceUsd.toFixed(2)}
                    </td>
                    <td className="px-3 py-2 text-right font-mono text-info tabular-nums">
                      {ev.shadow.avgPriceDiffBps >= 0 ? "+" : ""}
                      {ev.shadow.avgPriceDiffBps} bps
                    </td>
                    <td className="px-3 py-2 text-right font-mono text-warn tabular-nums">
                      {ev.shadow.basisBps.toFixed(1)} bps
                    </td>
                    <td className="px-3 py-2 font-mono text-[11px] text-muted">
                      {ev.reason}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {events.length > pageSize && (
            <MotionPagination
              page={logPage}
              totalItems={events.length}
              pageSize={pageSize}
              onPageChange={setLogPage}
            />
          )}
        </div>
      )}
    </div>
  );
}
