"use client";
import { formatFirewallReason } from "@/lib/ui-labels";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Activity,
  BadgeCheck,
  Check,
  Copy,
  Play,
  Radio,
  ShieldAlert,
  Webhook,
} from "lucide-react";
import type {
  GateEvaluationResult,
  StrategyPassportRecord,
  WebhookEvaluationResult,
} from "@temper/core";
import { MotionPagination } from "./motion/pagination";
import { AgentProgress } from "./motion/agent-progress";
import { playTabTick } from "@/lib/sound";

function formatTradingViewAlertJson(params: {
  ticker: string;
  poolAddress: string;
  timeframe: "5m" | "15m" | "1h" | "1d";
  strategyName: string;
  scriptSha256: string;
  passportId: string;
  notionalUsd: number;
}): string {
  return JSON.stringify(
    {
      secret: "<YOUR_TEMPER_WEBHOOK_SECRET>",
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

interface WebhookFeedResponse {
  mode: "LIVE_TRADINGVIEW" | "LOCAL_NO_SUB";
  secretConfigured: boolean;
  liveEventCount: number;
  totalEventCount: number;
  events: WebhookEvaluationResult[];
}

interface ShadowWebhookPanelProps {
  source: string;
  ticker: string;
  poolAddress: string;
  timeframe: "5m" | "15m" | "1h" | "1d";
  strategyName: string;
  latestPriceUsd: number;
  basisBps: number;
  gateEval: GateEvaluationResult | null;
  scriptEditedSincePass: boolean;
}

export function ShadowWebhookPanel({
  source,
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
  const [mintError, setMintError] = useState<string | null>(null);
  const [mintedPassport, setMintedPassport] = useState<StrategyPassportRecord | null>(null);

  useEffect(() => {
    setMintedPassport(null);
    setMintError(null);
  }, [poolAddress, timeframe, gateEval?.scriptSha256]);
  const [events, setEvents] = useState<WebhookEvaluationResult[]>([]);
  const [webhookMode, setWebhookMode] = useState<"LIVE_TRADINGVIEW" | "LOCAL_NO_SUB">(
    "LOCAL_NO_SUB"
  );
  const [liveEventCount, setLiveEventCount] = useState(0);
  const [logPage, setLogPage] = useState(1);
  const [copiedTpl, setCopiedTpl] = useState(false);

  const loadFeed = useCallback(async () => {
    try {
      const res = await fetch("/api/webhook/tv", { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as WebhookFeedResponse;
      setWebhookMode(data.mode);
      setLiveEventCount(data.liveEventCount);
      if (Array.isArray(data.events)) {
        setEvents(data.events);
      }
    } catch {
      // ignore transient poll errors
    }
  }, []);

  useEffect(() => {
    void loadFeed();
    const timer = setInterval(() => {
      void loadFeed();
    }, 15_000);
    return () => clearInterval(timer);
  }, [loadFeed]);

  const alertTemplate = useMemo(
    () =>
      formatTradingViewAlertJson({
        ticker,
        poolAddress,
        timeframe,
        strategyName,
        scriptSha256: gateEval?.scriptSha256 ?? "run-preflight-gate-to-bind-sha256",
        passportId: mintedPassport?.id ?? "<mint-passport-after-gate-pass>",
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
          passportId: mintedPassport?.id,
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
    setMintError(null);
    playTabTick();
    try {
      const res = await fetch("/api/passports", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name: strategyName,
          source,
          poolAddress,
          timeframe,
        }),
      });
      if (res.ok) {
        const json = (await res.json()) as { passport: StrategyPassportRecord };
        setMintedPassport(json.passport);
      } else {
        setMintError(
          res.status === 429
            ? "Rate limit reached while minting. Wait a few seconds and retry."
            : "Could not mint Strategy Passport — ensure your strategy passes the Preflight Gate."
        );
      }
    } catch {
      setMintError("Network error while minting Strategy Passport. Please retry.");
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
      {/* Top Action Bar: Live Feed Mode Badge + Simulate Live Bar / Alert + Mint Shareable Passport */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-control border border-line bg-bg-soft p-3.5">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-fg">
            <Webhook className="size-3.5 text-accent" />
            <span>TradingView Webhook &amp; Parallel Shadow Mode</span>
            {webhookMode === "LIVE_TRADINGVIEW" ? (
              <span className="inline-flex items-center gap-1 rounded-pill border border-success/40 bg-success-bg px-2 py-0.5 text-[10px] font-semibold text-success">
                <Radio className="size-2.5" />
                FULL LIVE FEED ({liveEventCount} TV {liveEventCount === 1 ? "ALERT" : "ALERTS"})
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-pill border border-line bg-surface px-2 py-0.5 text-[10px] font-semibold text-muted">
                LOCAL NO-SUB MODE
              </span>
            )}
          </div>
          <p className="mt-0.5 text-[11px] text-muted">
            {webhookMode === "LIVE_TRADINGVIEW"
              ? "Live server feed receives real TradingView Premium alerts for all visitors — zero personal subscription required to watch or simulate."
              : "Runs locally with zero TradingView subscription. Use the simulate buttons below to test webhook intake, or view the live TradingView feed on the hosted app."}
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
          {minting ? (
            <div className="inline-flex h-8 items-center rounded-control border border-line bg-surface px-3">
              <AgentProgress label="Minting" compact />
            </div>
          ) : (
            <button
              type="button"
              disabled={!gateEval?.passed || scriptEditedSincePass}
              title={
                !gateEval?.passed
                  ? "Pass the 7-Point Preflight Gate tab first to unlock minting"
                  : scriptEditedSincePass
                  ? "Re-run the Preflight Gate after editing your script"
                  : "Mint a fresh Strategy Passport for this strategy"
              }
              onClick={handleMintPassport}
              className="inline-flex h-8 items-center gap-1.5 rounded-control border border-line bg-surface px-3 text-xs font-medium text-fg transition-colors hover:bg-surface-2 disabled:cursor-not-allowed disabled:opacity-45"
            >
              <BadgeCheck className="size-3.5 text-preview" />
              Mint Shareable Passport
            </button>
          )}
        </div>
      </div>

      {/* Minted Passport Status Banner (no hidden sample fallback) */}
      {mintError ? (
        <div className="rounded-control border border-danger/35 bg-danger-bg/60 px-3.5 py-2 text-xs text-danger">
          {mintError}
        </div>
      ) : null}

      {mintedPassport ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-control border border-success/30 bg-success-bg/40 px-4 py-2.5 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <BadgeCheck className="size-4 text-success" />
            <span className="font-semibold text-fg">Minted Strategy Passport:</span>
            <span className="text-[11px] font-caption text-muted">
              /passport/{mintedPassport.id}
            </span>
          </div>
          <div className="flex items-center gap-3">
            <Link
              href={`/passport/${mintedPassport.id}`}
              className="inline-flex items-center gap-1 font-medium text-link hover:underline"
            >
              Open Public Passport
            </Link>
            <Link
              href={`/api/actions/mirror/${mintedPassport.id}`}
              target="_blank"
              className="inline-flex items-center gap-1 text-[11px] text-muted hover:text-fg"
            >
              Blink JSON
            </Link>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-control border border-line bg-bg-soft px-4 py-2.5 text-xs">
          <div className="flex items-center gap-2 text-muted">
            <BadgeCheck className="size-4 shrink-0 text-muted" />
            <span>
              {gateEval?.passed && !scriptEditedSincePass
                ? "Preflight Gate passed. Click Mint Shareable Passport above to create your live public passport."
                : scriptEditedSincePass
                ? "Script edited since last Gate Pass. Re-run the Preflight Gate tab to unlock passport minting."
                : "No Strategy Passport minted for this session yet. Run and pass the Preflight Gate tab first to unlock Mint Shareable Passport."}
            </span>
          </div>
        </div>
      )}

      {/* 2-Column Split: 3-Way Shadow Reality Check (Left) + TradingView Alert Template (Right) */}
      <div className="grid gap-4 lg:grid-cols-12">
        <div className="space-y-3 rounded-control border border-line bg-bg-soft/60 p-4 lg:col-span-7">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-fg">
              <Activity className="size-3.5 text-success" />
              3-Way Shadow Reality Check
            </span>
            <span className="text-[11px] text-muted">
              Pine Bar-Close vs. CLMM Sim vs. Jupiter Fill
            </span>
          </div>

          {latestEvent ? (
            <div className="space-y-3">
              <div className="grid grid-cols-3 gap-2.5">
                <div className="rounded-control border border-line bg-surface p-3">
                  <div className="text-[10px] uppercase tracking-wider text-muted">
                    Pine Bar-Close
                  </div>
                  <div className="mt-1 text-sm font-semibold tabular-nums text-fg">
                    ${latestEvent.shadow.pineBarClosePx.toFixed(2)}
                  </div>
                  <div className="mt-0.5 text-[10px] text-muted">
                    0.0 bps reference
                  </div>
                </div>
                <div className="rounded-control border border-line bg-surface p-3">
                  <div className="text-[10px] uppercase tracking-wider text-muted">
                    CLMM Sim Fill
                  </div>
                  <div className="mt-1 text-sm font-semibold tabular-nums text-fg">
                    ${latestEvent.shadow.simulatedClmmFillPx.toFixed(2)}
                  </div>
                  <div className="mt-0.5 text-[10px] text-warning">
                    +{latestEvent.shadow.simVsSignalBps.toFixed(1)} bps drag
                  </div>
                </div>
                <div className="rounded-control border border-line bg-surface p-3">
                  <div className="text-[10px] uppercase tracking-wider text-muted">
                    Jupiter Quote Fill
                  </div>
                  <div className="mt-1 text-sm font-semibold tabular-nums text-fg">
                    ${latestEvent.shadow.actualJupiterFillPx.toFixed(2)}
                  </div>
                  <div className="mt-0.5 text-[10px] text-link">
                    +{latestEvent.shadow.jupVsSignalBps.toFixed(1)} bps total
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2.5 text-xs">
                <div className="rounded-control border border-line bg-surface px-3 py-2">
                  <span className="text-[10px] text-muted">Sim vs. Jup Drift</span>
                  <div className="font-semibold tabular-nums text-fg">
                    {latestEvent.shadow.avgPriceDiffBps >= 0 ? "+" : ""}
                    {latestEvent.shadow.avgPriceDiffBps.toFixed(1)} bps
                  </div>
                </div>
                <div className="rounded-control border border-line bg-surface px-3 py-2">
                  <span className="text-[10px] text-muted">Qty Fill Parity</span>
                  <div className="font-semibold tabular-nums text-fg">
                    {latestEvent.shadow.executedQtyDiffPct.toFixed(2)}% diff
                  </div>
                </div>
                <div className="rounded-control border border-line bg-surface px-3 py-2">
                  <span className="text-[10px] text-muted">Status Match</span>
                  <div
                    className={`font-semibold ${
                      latestEvent.shadow.statusMatch ? "text-success" : "text-danger"
                    }`}
                  >
                    {latestEvent.shadow.statusMatch ? "MATCHED" : "DIVERGED"}
                  </div>
                </div>
              </div>

              {/* Calibration Hints */}
              {latestEvent.shadow.hints.map((hint, i) => (
                <div
                  key={`${hint.code}-${i}`}
                  className={`rounded-control border p-3 text-xs ${
                    hint.severity === "OK"
                      ? "border-success/35 bg-success-bg text-success"
                      : hint.severity === "ACTION"
                        ? "border-danger/35 bg-danger-bg text-danger"
                        : "border-warning/35 bg-warning-bg text-warning"
                  }`}
                >
                  <div className="text-[10px] font-semibold uppercase tracking-wider">
                    Calibration Hint · {formatFirewallReason(hint.code)}
                  </div>
                  <p className="mt-1 leading-relaxed text-fg">{hint.message}</p>
                </div>
              ))}

              {latestEvent.memoJson && (
                <div className="rounded-control border border-line bg-surface p-2.5 text-[10px] text-muted">
                  <div className="mb-1 flex items-center justify-between text-fg">
                    <span>SPL Memo v2 Payload</span>
                    <span className="text-success">{latestEvent.memoBytes} / 566 bytes</span>
                  </div>
                  <div className="break-all text-muted">{latestEvent.memoJson}</div>
                </div>
              )}
            </div>
          ) : (
            <div className="rounded-control border border-dashed border-line bg-surface/50 px-4 py-8 text-center text-xs text-muted">
              Click{" "}
              <span className="font-medium text-fg">Simulate Live Alert (Clean)</span> or{" "}
              <span className="font-medium text-fg">Simulate +140 bps Breach</span> to run the
              full webhook, Risk Firewall, 3-Way Shadow Reality Check, and SPL Memo v2 pipeline.
            </div>
          )}
        </div>

        {/* Right: 1-Click TradingView alert_message JSON */}
        <div className="flex flex-col rounded-control border border-line bg-bg-soft/60 p-4 lg:col-span-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-fg">
              TradingView Alert JSON Template
            </span>
            <button
              type="button"
              onClick={copyTemplate}
              className="inline-flex h-7 items-center gap-1 rounded-control border border-line bg-surface px-2.5 text-[11px] font-medium text-fg hover:bg-surface-2"
            >
              {copiedTpl ? (
                <>
                  <Check className="size-3 text-success" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="size-3" />
                  Copy JSON
                </>
              )}
            </button>
          </div>
          <p className="mt-1 text-[11px] text-muted">
            Webhook URL: <code className="text-fg">/api/webhook/tv</code> · Optional
            server secret via <code className="text-fg">TEMPER_WEBHOOK_SECRET</code>.
          </p>
          <pre className="mt-2.5 flex-1 overflow-x-auto rounded-control border border-line bg-surface p-3 text-[11px] leading-relaxed text-fg">
            {alertTemplate}
          </pre>
        </div>
      </div>

      {/* Paginated Webhook Event Log (<= 10 rows per page global rule) */}
      <div className="overflow-hidden rounded-control border border-line bg-surface">
        <div className="flex items-center justify-between border-b border-line px-4 py-2.5">
          <span className="text-xs font-semibold text-fg">
            Webhook &amp; Shadow Event Log ({events.length})
          </span>
          <span className="text-[11px] text-muted">
            Webhook Intake · Powered by CoinGecko API
          </span>
        </div>

        {events.length === 0 ? (
          <div className="px-4 py-5 text-center text-xs text-muted">
            No webhook events recorded yet. Trigger a simulated alert above or wait for the next live TradingView bar close.
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-[11px]">
                <thead className="border-b border-line bg-bg-soft text-[10px] uppercase tracking-wider text-muted">
                  <tr>
                    <th className="px-4 py-2">Time (UTC)</th>
                    <th className="px-4 py-2">Source</th>
                    <th className="px-4 py-2">Pool</th>
                    <th className="px-4 py-2">Action</th>
                    <th className="px-4 py-2 text-right">Signal Px</th>
                    <th className="px-4 py-2 text-right">Jup Drag</th>
                    <th className="px-4 py-2">Verdict</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {pageRows.map((ev, idx) => (
                    <tr key={`${ev.receivedAtIso}-${idx}`} className="hover:bg-bg-soft/60">
                      <td className="px-4 py-2 text-muted">
                        {ev.receivedAtIso.slice(11, 19)}
                      </td>
                      <td className="px-4 py-2">
                        <span
                          className={`rounded-pill px-2 py-0.5 text-[10px] font-semibold ${
                            ev.simulated
                              ? "border border-line bg-bg-soft text-muted"
                              : "border border-success/40 bg-success-bg text-success"
                          }`}
                        >
                          {ev.simulated ? "SIMULATED" : "LIVE TV"}
                        </span>
                      </td>
                      <td className="px-4 py-2 font-semibold text-fg">{ev.ticker}</td>
                      <td className="px-4 py-2 uppercase text-fg">{ev.action}</td>
                      <td className="px-4 py-2 text-right tabular-nums text-fg">
                        ${ev.signalPriceUsd.toFixed(2)}
                      </td>
                      <td className="px-4 py-2 text-right tabular-nums text-warning">
                        +{ev.shadow.jupVsSignalBps.toFixed(1)} bps
                      </td>
                      <td className="px-4 py-2">
                        <span
                          className={`rounded-pill px-2 py-0.5 text-[10px] font-semibold ${
                            ev.accepted
                              ? "bg-success-bg text-success"
                              : "bg-danger-bg text-danger"
                          }`}
                        >
                          {ev.accepted ? "Allowed" : formatFirewallReason(ev.reason)}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {events.length > pageSize && (
              <div className="border-t border-line px-4 py-2.5">
                <MotionPagination
                  page={logPage}
                  totalItems={events.length}
                  pageSize={pageSize}
                  onPageChange={setLogPage}
                />
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
