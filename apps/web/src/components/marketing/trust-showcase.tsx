"use client";

import type { CSSProperties, ReactNode } from "react";
import { useState } from "react";
import {
  AlertTriangle,
  Check,
  Coins,
  KeyRound,
  RefreshCw,
  ShieldCheck,
  UserX,
  Wallet,
} from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { TemperLogoMark } from "@/components/brand/logo";
import { playSelectTick } from "@/lib/sound";
import { cn } from "@/lib/utils";

const ADVANCE_MS = 6000;

interface TrustPoint {
  id: string;
  icon: typeof KeyRound;
  title: string;
  body: string;
  visual: ReactNode;
}

function ApprovalRow({
  logo,
  wallet,
  what,
  actionLabel = "Approve",
}: {
  logo: ReactNode;
  wallet: string;
  what: string;
  actionLabel?: string;
}) {
  return (
    <div className="flex items-center gap-3 rounded-2xl bg-[#1a1a1f] p-3.5 text-white shadow-[0_14px_34px_rgba(0,0,0,0.45)] ring-1 ring-white/10">
      {logo}
      <span className="min-w-0 flex-1 text-left">
        <span className="block text-sm font-medium text-white">{wallet}</span>
        <span className="block truncate text-xs text-[#9898a0]">{what}</span>
      </span>
      <span className="shrink-0 rounded-full bg-accent px-3 py-1 text-xs font-medium text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.28)]">
        {actionLabel}
      </span>
    </div>
  );
}

interface TimelineStep {
  id: string;
  title: string;
  state: "done" | "failed";
}

function GuardTimeline({
  steps,
  reduced,
}: {
  steps: readonly TimelineStep[];
  reduced: boolean;
}) {
  return (
    <ol className="relative text-left">
      {steps.map((step, i) => {
        const last = i === steps.length - 1;
        return (
          <li key={step.id} className="relative flex gap-4 pb-6 last:pb-0">
            {!last ? (
              <span
                aria-hidden="true"
                className="absolute top-9 bottom-1 left-[17px] w-0.5 overflow-hidden rounded-full bg-white/12"
              >
                <motion.span
                  className="block w-full bg-[#16c784]"
                  initial={false}
                  animate={{ height: step.state === "done" ? "100%" : "0%" }}
                  transition={{
                    duration: reduced ? 0 : 0.6,
                    ease: [0.22, 1, 0.36, 1],
                  }}
                />
              </span>
            ) : null}
            <span className="relative z-10 shrink-0">
              <span
                className={cn(
                  "flex size-9 items-center justify-center rounded-[11px] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.28),0_8px_18px_rgba(0,0,0,0.35)]",
                  step.state === "done"
                    ? "bg-gradient-to-b from-[#22d38a] to-[#089981]"
                    : "bg-gradient-to-b from-[#ff5260] to-[#d92638]"
                )}
              >
                {step.state === "done" ? (
                  <Check className="size-4 stroke-[2.5]" aria-hidden="true" />
                ) : (
                  <AlertTriangle className="size-4 stroke-[2.2]" aria-hidden="true" />
                )}
              </span>
            </span>
            <div className="min-w-0 flex-1 pt-1.5">
              <p className="text-sm font-medium text-white">{step.title}</p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

function FeeBreakdownCard() {
  return (
    <div className="flex w-full max-w-sm flex-col gap-3 rounded-3xl bg-[#1a1a1f] p-5 text-left text-sm text-white shadow-[0_20px_48px_rgba(0,0,0,0.5)] ring-1 ring-white/10">
      <p className="text-[11px] font-medium uppercase tracking-[0.09em] text-[#8e8e93]">
        Live · 100 USDC on Solana → NVDAx
      </p>
      <dl className="flex flex-col gap-2.5 text-[13px]">
        <div className="flex items-center justify-between gap-3">
          <dt className="flex items-center gap-2 text-[#a1a1aa]">
            <span className="size-2 rounded-full bg-[#1d6bff]" aria-hidden="true" />
            Jupiter Swap V1 impact
          </dt>
          <dd className="font-medium text-white tabular-nums">11 bps</dd>
        </div>
        <div className="flex items-center justify-between gap-3">
          <dt className="flex items-center gap-2 text-[#a1a1aa]">
            <span className="size-2 rounded-full bg-[#16c784]" aria-hidden="true" />
            Pyth NVDA/USD basis
          </dt>
          <dd className="font-medium text-white tabular-nums">+14 bps</dd>
        </div>
        <div className="flex items-center justify-between gap-3 text-[#a1a1aa]">
          <dt className="flex items-center gap-2">
            <span className="size-2 rounded-full bg-[#9575ff]" aria-hidden="true" />
            Solana priority fee
          </dt>
          <dd className="text-xs text-[#8e8e93]">read live in the app</dd>
        </div>
        <div className="mt-1 flex items-center justify-between border-t border-white/10 pt-3 font-medium">
          <dt className="text-white">Total drag before gas</dt>
          <dd className="text-[#16c784] tabular-nums">25 bps</dd>
        </div>
      </dl>
    </div>
  );
}

export function TrustShowcase() {
  const [active, setActive] = useState(0);
  const still = Boolean(useReducedMotion());

  const points: readonly TrustPoint[] = [
    {
      id: "custody",
      icon: KeyRound,
      title: "Your keys, your policy PDA",
      body: "Temper never holds custody of your funds. Your own wallet approves a bounded SPL Token allowance to an on-chain Anchor Policy PDA, and you can revoke it in one click.",
      visual: (
        <div className="flex w-full max-w-sm flex-col gap-3">
          <ApprovalRow
            logo={
              <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-xl bg-[#1d6bff]/18 text-[#5b9cf6]">
                <Wallet className="size-4" aria-hidden="true" />
              </span>
            }
            wallet="Your Solana wallet"
            what="Delegate 250 USDC allowance to Policy PDA"
            actionLabel="Approve"
          />
          <ApprovalRow
            logo={
              <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-xl bg-[#16c784]/18 text-[#16c784]">
                <ShieldCheck className="size-4" aria-hidden="true" />
              </span>
            }
            wallet="Anchor Risk Firewall"
            what="Enforce ±75 bps basis & daily loss cap"
            actionLabel="Approve"
          />
        </div>
      ),
    },
    {
      id: "gate",
      icon: RefreshCw,
      title: "Holdout gate built in",
      body: "If a Pine script repaints or bleeds through weekend liquidity cliffs, the 70/30 unseen holdout gate blocks live execution and suggests a 1-click session guard.",
      visual: (
        <div className="w-full max-w-sm rounded-3xl bg-[#1a1a1f] p-5 shadow-[0_20px_48px_rgba(0,0,0,0.5)] ring-1 ring-white/10">
          <GuardTimeline
            reduced={still}
            steps={[
              { id: "lint", title: "Static Pine Linter passed", state: "done" },
              { id: "slip", title: "Weekend slippage > 75 bps blocked", state: "failed" },
              { id: "pass", title: "24h signed Gate Pass minted", state: "done" },
            ]}
          />
        </div>
      ),
    },
    {
      id: "fees",
      icon: Coins,
      title: "Every bps before you sign",
      body: "Jupiter Swap V1 price impact, Pyth US equity basis spread, and Auto-TWAP slice count are calculated in basis points before your first approval.",
      visual: <FeeBreakdownCard />,
    },
    {
      id: "account",
      icon: UserX,
      title: "No account, no sign-up",
      body: "No email, no password, no custody. Connect any Solana wallet, replay strategies in your browser Web Worker, and anchor SPL Memo v2 receipts on-chain.",
      visual: (
        <div className="flex w-full max-w-sm flex-col items-center gap-3 rounded-3xl bg-[#1a1a1f] p-6 text-center text-white shadow-[0_20px_48px_rgba(0,0,0,0.5)] ring-1 ring-white/10">
          <TemperLogoMark className="size-12 rounded-2xl" />
          <p className="text-base font-medium text-white">Connect, gate, trade.</p>
          <p className="text-sm text-[#9898a0]">
            Non-custodial on Solana. Verified on-chain, nowhere else.
          </p>
        </div>
      ),
    },
  ];

  const point = points[active] ?? points[0];

  return (
    <section
      id="trust"
      className="border-b border-line bg-bg py-24 sm:py-28"
    >
      <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">
        <div className="grid items-center gap-10 lg:grid-cols-[1fr_1.1fr]">
          {/* Left column: exact Hashi borderless list with full-row sweep fill */}
          <div className="flex flex-col gap-6">
            <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-muted">
              / Trust
            </p>
            <h2 className="text-3xl font-medium tracking-[-0.03em] text-fg text-balance sm:text-[42px] sm:leading-[1.08]">
              Safe by design, not by promise.
            </h2>

            <ul className="flex flex-col gap-2">
              {points.map((p, i) => {
                const IconComp = p.icon;
                const isActive = i === active;
                return (
                  <li key={p.id}>
                    <button
                      type="button"
                      onClick={() => {
                        playSelectTick(true);
                        setActive(i);
                      }}
                      aria-pressed={isActive}
                      className={cn(
                        "relative w-full overflow-hidden rounded-2xl px-4 py-3.5 text-left transition-colors",
                        isActive
                          ? "bg-surface ring-1 ring-line"
                          : "hover:bg-surface"
                      )}
                    >
                      {isActive && !still ? (
                        <>
                          <span
                            key={`${p.id}-${active}-fill`}
                            aria-hidden="true"
                            className="temper-progress-fill pointer-events-none absolute inset-0"
                            style={
                              {
                                "--progress-duration": `${ADVANCE_MS}ms`,
                                background:
                                  "linear-gradient(90deg, rgba(29, 107, 255, 0.14) 0%, rgba(29, 107, 255, 0.28) 100%)",
                              } as CSSProperties
                            }
                            onAnimationEnd={() =>
                              setActive((n) => (n + 1) % points.length)
                            }
                          />
                          <span
                            key={`${p.id}-${active}-bar`}
                            aria-hidden="true"
                            className="temper-progress-fill pointer-events-none absolute inset-x-0 bottom-0 h-[3px]"
                            style={
                              {
                                "--progress-duration": `${ADVANCE_MS}ms`,
                                backgroundColor: "var(--accent)",
                              } as CSSProperties
                            }
                          />
                        </>
                      ) : null}

                      <span className="relative flex items-center gap-3 text-sm font-medium text-fg">
                        <IconComp
                          className={cn(
                            "size-4 shrink-0",
                            isActive ? "text-fg" : "text-muted"
                          )}
                          aria-hidden="true"
                        />
                        {p.title}
                      </span>

                      {isActive ? (
                        <span className="relative mt-1.5 block pl-7 text-sm leading-relaxed text-muted">
                          {p.body}
                        </span>
                      ) : null}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>

          {/* Right column: exact Hashi dark device panel with dot-grid, blurred bottom glow & tilted rising visual */}
          <div className="relative isolate flex min-h-[24rem] flex-col overflow-hidden rounded-[2.25rem] bg-[#121111] p-6 text-white shadow-[0_28px_72px_rgba(0,0,0,0.34)] ring-1 ring-white/10 sm:min-h-[30rem] sm:p-8">
            {/* Subtle fading dot-grid pattern */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 -z-10"
              style={{
                backgroundImage:
                  "radial-gradient(circle, rgba(255, 255, 255, 0.08) 1px, transparent 1px)",
                backgroundSize: "18px 18px",
                WebkitMaskImage:
                  "linear-gradient(to bottom, black 0%, transparent 75%)",
                maskImage:
                  "linear-gradient(to bottom, black 0%, transparent 75%)",
              }}
            />

            {/* Large blurred bottom radial glow (Temper Electric Blue) */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -bottom-40 left-1/2 -z-10 h-96 w-[130%] -translate-x-1/2 rounded-full blur-2xl"
              style={{
                background:
                  "radial-gradient(closest-side, rgba(29, 107, 255, 0.55), rgba(91, 156, 246, 0.2) 55%, transparent)",
              }}
            />

            {/* Top caption bar */}
            <div className="flex items-center justify-between text-[11px] font-medium uppercase tracking-[0.08em] text-white/55">
              <span>
                / 0{active + 1} — {point.title}
              </span>
              <span className="tabular-nums">
                {active + 1} / {points.length}
              </span>
            </div>

            {/* Tilted rising showcase card */}
            <div className="flex flex-1 items-center justify-center py-8">
              <div
                key={point.id}
                className="temper-rise flex w-full justify-center"
              >
                <div className="flex w-full max-w-sm -rotate-2 justify-center drop-shadow-[0_30px_40px_rgba(0,0,0,0.55)]">
                  {point.visual}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
