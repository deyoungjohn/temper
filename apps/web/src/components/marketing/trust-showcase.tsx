"use client";

import { useEffect, useState } from "react";
import {
  CheckCircle2,
  KeyRound,
  ReceiptText,
  ShieldAlert,
  ShieldCheck,
  UserX,
  Wallet,
} from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { TemperLogoMark } from "@/components/brand/logo";
import { EASE_OUT } from "@/components/ui/motion";
import { playSelectTick } from "@/lib/sound";
import { cn } from "@/lib/utils";

interface TrustStep {
  id: string;
  number: string;
  codeLabel: string;
  title: string;
  description: string;
  icon: typeof KeyRound;
}

const TRUST_STEPS: readonly TrustStep[] = [
  {
    id: "keys",
    number: "01",
    codeLabel: "YOUR KEYS, YOUR POLICY PDA",
    title: "Your keys, your policy PDA",
    description:
      "Temper never holds custody of your funds. Your wallet approves a bounded SPL Token allowance to an on-chain Anchor Policy PDA, and you can revoke access in one click.",
    icon: KeyRound,
  },
  {
    id: "gate",
    number: "02",
    codeLabel: "HOLDOUT GATE BUILT IN",
    title: "Holdout gate built in",
    description:
      "Every Pine script is linted for lookahead leaks and replayed on a 30% unseen holdout window against real Raydium depth before a 24-hour Gate Pass is minted.",
    icon: ShieldCheck,
  },
  {
    id: "bps",
    number: "03",
    codeLabel: "EVERY BPS BEFORE YOU SIGN",
    title: "Every bps before you sign",
    description:
      "CLMM depth ladder slippage, Pyth equity basis spread, and Auto-TWAP slice count are calculated up front before any Jupiter swap ever executes.",
    icon: ReceiptText,
  },
  {
    id: "no-account",
    number: "04",
    codeLabel: "NO ACCOUNT, NO SIGN-UP",
    title: "No account, no sign-up",
    description:
      "No email, no password, no custody. Connect any Solana wallet, verify strategies in your browser Web Worker, and anchor SPL Memo v2 receipts on-chain.",
    icon: UserX,
  },
];

const CYCLE_MS = 6000;

function StageCard({ stepIndex }: { stepIndex: number }) {
  if (stepIndex === 0) {
    return (
      <div className="w-full max-w-[420px] space-y-3">
        <div className="flex items-center justify-between gap-4 rounded-xl border border-white/10 bg-[#141418]/95 px-4 py-3.5 shadow-[0_16px_40px_rgba(0,0,0,0.45)]">
          <div className="flex items-center gap-3 min-w-0">
            <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg bg-[#1d6bff]/18 text-[#5b9cf6]">
              <Wallet className="size-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <div className="text-xs font-medium text-white">Your Solana wallet</div>
              <div className="truncate text-[11px] text-[#9898a0]">
                Delegate 250 USDC cap to Policy PDA
              </div>
            </div>
          </div>
          <span className="shrink-0 rounded-md bg-[#1d6bff] px-3 py-1 text-[11px] font-medium text-white">
            Approve
          </span>
        </div>

        <div className="flex items-center justify-between gap-4 rounded-xl border border-white/10 bg-[#141418]/95 px-4 py-3.5 shadow-[0_16px_40px_rgba(0,0,0,0.45)]">
          <div className="flex items-center gap-3 min-w-0">
            <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg bg-[#16c784]/15 text-[#16c784]">
              <ShieldCheck className="size-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <div className="text-xs font-medium text-white">Anchor Risk Firewall</div>
              <div className="truncate text-[11px] text-[#9898a0]">
                Enforce ±75 bps basis &amp; daily loss limit
              </div>
            </div>
          </div>
          <span className="shrink-0 rounded-md border border-[#16c784]/35 bg-[#16c784]/15 px-3 py-1 text-[11px] font-medium text-[#16c784]">
            Enforced
          </span>
        </div>
      </div>
    );
  }

  if (stepIndex === 1) {
    return (
      <div className="w-full max-w-[380px] space-y-2.5 rounded-2xl border border-white/10 bg-[#121216]/95 p-4 shadow-[0_22px_54px_rgba(0,0,0,0.5)]">
        <div className="flex items-center gap-3 rounded-xl border border-white/8 bg-[#18181d] px-3.5 py-2.5">
          <span className="inline-flex size-6 shrink-0 items-center justify-center rounded-md bg-[#16c784]/18 text-[#16c784]">
            <CheckCircle2 className="size-3.5" aria-hidden="true" />
          </span>
          <span className="text-xs font-medium text-white">
            Static Pine Linter passed (0 leaks)
          </span>
        </div>

        <div className="flex items-center gap-3 rounded-xl border border-[#f23645]/25 bg-[#1d1417] px-3.5 py-2.5">
          <span className="inline-flex size-6 shrink-0 items-center justify-center rounded-md bg-[#f23645]/20 text-[#f23645]">
            <ShieldAlert className="size-3.5" aria-hidden="true" />
          </span>
          <span className="text-xs font-medium text-[#fda4af]">
            Weekend slippage &gt; 75 bps auto-blocked
          </span>
        </div>

        <div className="flex items-center gap-3 rounded-xl border border-white/8 bg-[#18181d] px-3.5 py-2.5">
          <span className="inline-flex size-6 shrink-0 items-center justify-center rounded-md bg-[#16c784]/18 text-[#16c784]">
            <CheckCircle2 className="size-3.5" aria-hidden="true" />
          </span>
          <span className="text-xs font-medium text-white">
            24h signed Gate Pass minted
          </span>
        </div>
      </div>
    );
  }

  if (stepIndex === 2) {
    return (
      <div className="w-full max-w-[400px] rounded-2xl border border-white/10 bg-[#131317]/95 p-5 shadow-[0_22px_54px_rgba(0,0,0,0.52)]">
        <div className="text-[10px] font-medium tracking-[0.12em] uppercase text-[#8e8e93]">
          Live · 100 USDC to NVDAx · Raydium CLMM
        </div>

        <div className="mt-4 space-y-2.5 text-xs">
          <div className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-2 text-[#d4d4d8]">
              <span className="size-2 rounded-full bg-[#1d6bff]" aria-hidden="true" />
              Jupiter Swap V1 price impact
            </span>
            <span className="font-medium text-white tabular-nums">11 bps</span>
          </div>
          <div className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-2 text-[#d4d4d8]">
              <span className="size-2 rounded-full bg-[#16c784]" aria-hidden="true" />
              Pyth NVDA/USD equity basis
            </span>
            <span className="font-medium text-white tabular-nums">+14 bps</span>
          </div>
          <div className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-2 text-[#d4d4d8]">
              <span className="size-2 rounded-full bg-[#9575ff]" aria-hidden="true" />
              Auto-TWAP execution plan
            </span>
            <span className="font-medium text-[#b0b4ba] tabular-nums">
              1 slice · single-shot
            </span>
          </div>
        </div>

        <div className="mt-4 flex items-center justify-between border-t border-white/10 pt-3 text-xs">
          <span className="font-medium text-[#9898a0]">Total estimated drag</span>
          <span className="font-semibold text-[#16c784] tabular-nums">25 bps</span>
        </div>
      </div>
    );
  }

  return (
    <div className="flex w-full max-w-[360px] flex-col items-center rounded-2xl border border-white/10 bg-[#141418]/95 px-6 py-8 text-center shadow-[0_22px_54px_rgba(0,0,0,0.52)]">
      <TemperLogoMark className="size-10 rounded-xl" />
      <div className="mt-4 text-sm font-medium text-white">
        Connect, gate, trade.
      </div>
      <p className="mt-1.5 text-xs text-[#9898a0]">
        Non-custodial on Solana. Verified on-chain, nowhere else.
      </p>
    </div>
  );
}

export function TrustShowcase() {
  const [activeIndex, setActiveIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const prefersReduced = useReducedMotion();

  useEffect(() => {
    if (paused || prefersReduced) return;
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % TRUST_STEPS.length);
    }, CYCLE_MS);
    return () => window.clearInterval(timer);
  }, [paused, prefersReduced]);

  const current = TRUST_STEPS[activeIndex];

  return (
    <section
      className="border-b border-line bg-bg py-20 sm:py-24"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="grid items-center gap-10 lg:grid-cols-12 lg:gap-12">
          {/* Left: Heading + Interactive 4-Step Accordion */}
          <div className="lg:col-span-5">
            <p className="text-[11px] font-medium tracking-[0.14em] uppercase text-muted">
              / Trust
            </p>
            <h2 className="mt-3 text-3xl font-medium tracking-[-0.03em] text-fg sm:text-[40px] sm:leading-[1.08]">
              Safe by design,
              <br />
              not by promise.
            </h2>

            <div className="mt-8 space-y-2" role="tablist" aria-label="Security guarantees">
              {TRUST_STEPS.map((step, idx) => {
                const Icon = step.icon;
                const isActive = idx === activeIndex;
                return (
                  <button
                    key={step.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => {
                      playSelectTick(true);
                      setActiveIndex(idx);
                    }}
                    className={cn(
                      "relative w-full overflow-hidden rounded-card border px-4 py-3.5 text-left transition-colors",
                      isActive
                        ? "border-line bg-surface shadow-sm"
                        : "border-transparent bg-transparent hover:bg-surface/60"
                    )}
                  >
                    <div className="flex items-center gap-3">
                      <span
                        className={cn(
                          "inline-flex size-7 shrink-0 items-center justify-center rounded-md border text-xs transition-colors",
                          isActive
                            ? "border-accent/30 bg-accent/12 text-accent-text"
                            : "border-line bg-surface-2 text-muted"
                        )}
                      >
                        <Icon className="size-3.5" aria-hidden="true" />
                      </span>
                      <span
                        className={cn(
                          "text-sm font-medium transition-colors",
                          isActive ? "text-fg" : "text-muted"
                        )}
                      >
                        {step.title}
                      </span>
                    </div>

                    <AnimatePresence initial={false}>
                      {isActive ? (
                        <motion.div
                          initial={{ height: 0, opacity: 0 }}
                          animate={{ height: "auto", opacity: 1 }}
                          exit={{ height: 0, opacity: 0 }}
                          transition={{ duration: 0.24, ease: EASE_OUT }}
                          className="overflow-hidden"
                        >
                          <p className="pt-2.5 pl-10 text-xs leading-relaxed text-muted">
                            {step.description}
                          </p>
                        </motion.div>
                      ) : null}
                    </AnimatePresence>

                    {isActive && !prefersReduced ? (
                      <motion.span
                        key={`bar-${activeIndex}-${paused ? "p" : "r"}`}
                        aria-hidden="true"
                        initial={{ scaleX: 0 }}
                        animate={{ scaleX: paused ? 0.35 : 1 }}
                        transition={{
                          duration: paused ? 0.2 : CYCLE_MS / 1000,
                          ease: "linear",
                        }}
                        className="absolute bottom-0 left-0 h-[2px] w-full origin-left bg-accent/80"
                      />
                    ) : null}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right: Dark Elevated Preview Stage */}
          <div className="lg:col-span-7">
            <div className="relative flex min-h-[380px] flex-col justify-between overflow-hidden rounded-[22px] border border-line bg-[#0b0b0e] p-6 text-white shadow-[0_24px_60px_rgba(0,0,0,0.22)] sm:min-h-[420px] sm:p-8">
              {/* Electric Blue atmospheric floor glow */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 bottom-0 h-52"
                style={{
                  background:
                    "radial-gradient(ellipse 75% 65% at 50% 100%, rgba(29, 107, 255, 0.30) 0%, rgba(29, 107, 255, 0.08) 48%, transparent 78%)",
                }}
              />

              {/* Stage header */}
              <div className="relative z-10 flex items-center justify-between gap-4 text-[11px] font-medium tracking-[0.12em] uppercase text-[#8e8e93]">
                <span className="truncate">
                  / {current.number} — {current.codeLabel}
                </span>
                <span className="shrink-0 tabular-nums">
                  {activeIndex + 1} / {TRUST_STEPS.length}
                </span>
              </div>

              {/* Tilted animated center showcase */}
              <div className="relative z-10 my-auto flex items-center justify-center py-8">
                <AnimatePresence mode="wait">
                  <motion.div
                    key={current.id}
                    initial={
                      prefersReduced
                        ? { opacity: 1 }
                        : { opacity: 0, y: 14, rotate: -3.2, scale: 0.97 }
                    }
                    animate={
                      prefersReduced
                        ? { opacity: 1 }
                        : { opacity: 1, y: 0, rotate: -1.8, scale: 1 }
                    }
                    exit={
                      prefersReduced
                        ? { opacity: 0 }
                        : { opacity: 0, y: -12, rotate: -0.6, scale: 0.98 }
                    }
                    transition={{ duration: 0.34, ease: EASE_OUT }}
                    className="flex w-full justify-center"
                  >
                    <StageCard stepIndex={activeIndex} />
                  </motion.div>
                </AnimatePresence>
              </div>

              {/* Subtle dot stepper */}
              <div className="relative z-10 flex items-center justify-center gap-2">
                {TRUST_STEPS.map((step, idx) => (
                  <button
                    key={step.id}
                    type="button"
                    aria-label={`Show step ${idx + 1}: ${step.title}`}
                    onClick={() => {
                      playSelectTick(true);
                      setActiveIndex(idx);
                    }}
                    className={cn(
                      "h-1.5 rounded-full transition-all",
                      idx === activeIndex
                        ? "w-6 bg-[#5b9cf6]"
                        : "w-1.5 bg-white/20 hover:bg-white/40"
                    )}
                  />
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
