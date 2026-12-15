"use client";

import { useState } from "react";
import {
  BarChart3,
  Bot,
  CheckCircle2,
  Code2,
  Database,
  ShieldCheck,
} from "lucide-react";
import { TemperLogoMark } from "@/components/brand/logo";

const LEFT_NODES = [
  { id: "pine", label: "Pine Script", sub: "v1–v6 .pine", y: 95, icon: Code2, delay: "0s" },
  { id: "cg", label: "CoinGecko", sub: "1,000 OHLCV & Basis", y: 185, icon: Database, delay: "0.8s" },
  { id: "jup", label: "Jupiter V1", sub: "CLMM Depth & Swaps", y: 275, icon: BarChart3, delay: "1.6s" },
] as const;

const RIGHT_NODES = [
  { id: "txns", label: "Verifiable Txns", sub: "Live Solscan Ledger", y: 95, icon: CheckCircle2, delay: "0.4s" },
  { id: "pda", label: "Policy PDA", sub: "Onchain Spend & Basis Caps", y: 185, icon: ShieldCheck, delay: "1.2s" },
  { id: "bot", label: "Executor Bot", sub: "24/7 Automated Swaps", y: 275, icon: Bot, delay: "2.0s" },
] as const;

export function TemperFlowDiagram() {
  const [hovered, setHovered] = useState<string | null>(null);

  return (
    <section className="border-b border-line bg-bg py-20">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="relative overflow-hidden rounded-[28px] border border-line bg-surface px-5 py-14 text-fg shadow-card sm:px-10 sm:py-16">
          {/* Centered Eyebrow + 2-Line Headline */}
          <div className="relative z-10 mx-auto max-w-2xl text-center">
            <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-muted">
              / Three Inputs, One Onchain Firewall
            </p>
            <h2 className="mt-3 text-3xl font-semibold leading-[1.12] tracking-[-0.03em] text-fg sm:text-5xl">
              From any Pine Script,
              <br />
              to guarded Solana equities.
            </h2>
          </div>

          {/* Desktop Animated Bezier Flow Stage */}
          <div className="relative z-10 mx-auto mt-10 hidden max-w-4xl md:block">
            <div className="relative h-[370px] w-full">
              {/* SVG Curved Paths + Glowing Traveling Light Beams */}
              <svg
                viewBox="0 0 900 370"
                fill="none"
                className="pointer-events-none absolute inset-0 h-full w-full"
                preserveAspectRatio="none"
              >
                <defs>
                  <linearGradient id="temper-beam-left" x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="#1d6bff" stopOpacity="0" />
                    <stop offset="65%" stopColor="#2962ff" stopOpacity="0.95" />
                    <stop offset="100%" stopColor="#5b9cf6" stopOpacity="1" />
                  </linearGradient>
                  <linearGradient id="temper-beam-right" x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="#2962ff" stopOpacity="1" />
                    <stop offset="50%" stopColor="#5b9cf6" stopOpacity="0.9" />
                    <stop offset="100%" stopColor="#16c784" stopOpacity="0" />
                  </linearGradient>
                </defs>

                {/* Left -> Center Curves */}
                {LEFT_NODES.map((node) => {
                  const d = `M 215 ${node.y} C 315 ${node.y}, 355 185, 422 185`;
                  const isActive = hovered === node.id;
                  return (
                    <g key={node.id}>
                      <path
                        d={d}
                        stroke={isActive ? "var(--accent)" : "var(--border)"}
                        strokeWidth={isActive ? 2 : 1.35}
                        className="transition-colors duration-200"
                      />
                      <path
                        d={d}
                        stroke="url(#temper-beam-left)"
                        strokeWidth="2.4"
                        strokeLinecap="round"
                        pathLength={100}
                        strokeDasharray="18 82"
                        style={{
                          animation: `temper-beam-slide 2.8s linear ${node.delay} infinite`,
                        }}
                      />
                    </g>
                  );
                })}

                {/* Center -> Right Curves */}
                {RIGHT_NODES.map((node) => {
                  const d = `M 478 185 C 545 185, 585 ${node.y}, 668 ${node.y}`;
                  const isActive = hovered === node.id;
                  return (
                    <g key={node.id}>
                      <path
                        d={d}
                        stroke={isActive ? "var(--success)" : "var(--border)"}
                        strokeWidth={isActive ? 2 : 1.35}
                        className="transition-colors duration-200"
                      />
                      <path
                        d={d}
                        stroke="url(#temper-beam-right)"
                        strokeWidth="2.4"
                        strokeLinecap="round"
                        pathLength={100}
                        strokeDasharray="18 82"
                        style={{
                          animation: `temper-beam-slide 2.8s linear ${node.delay} infinite`,
                        }}
                      />
                    </g>
                  );
                })}
              </svg>

              {/* Left Input Nodes */}
              {LEFT_NODES.map((node) => {
                const Icon = node.icon;
                return (
                  <div
                    key={node.id}
                    onMouseEnter={() => setHovered(node.id)}
                    onMouseLeave={() => setHovered(null)}
                    style={{ top: `${(node.y / 370) * 100}%` }}
                    className="absolute left-0 flex w-[215px] -translate-y-1/2 items-center justify-end gap-3 pr-2"
                  >
                    <div className="text-right">
                      <p className="text-xs font-semibold text-fg">{node.label}</p>
                      <p className="text-[10.5px] text-muted">{node.sub}</p>
                    </div>
                    <div className="grid size-11 shrink-0 place-items-center rounded-full border border-line bg-bg-soft text-accent-text shadow-sm transition-transform duration-200 hover:scale-105 hover:border-accent/60">
                      <Icon className="size-4" />
                    </div>
                  </div>
                );
              })}

              {/* Center Temper Hub */}
              <div className="absolute left-1/2 top-1/2 flex -translate-x-1/2 -translate-y-1/2 flex-col items-center">
                <div className="relative grid size-16 place-items-center rounded-[18px] border border-accent/50 bg-accent shadow-[0_10px_30px_rgba(29,107,255,0.35)]">
                  <TemperLogoMark />
                </div>
                <span className="mt-2.5 text-[10.5px] font-semibold uppercase tracking-[0.16em] text-muted">
                  Temper
                </span>
              </div>

              {/* Right Output Nodes */}
              {RIGHT_NODES.map((node) => {
                const Icon = node.icon;
                return (
                  <div
                    key={node.id}
                    onMouseEnter={() => setHovered(node.id)}
                    onMouseLeave={() => setHovered(null)}
                    style={{ top: `${(node.y / 370) * 100}%` }}
                    className="absolute right-0 flex w-[232px] -translate-y-1/2 items-center gap-3 pl-2"
                  >
                    <div className="grid size-11 shrink-0 place-items-center rounded-full border border-line bg-bg-soft text-success shadow-sm transition-transform duration-200 hover:scale-105 hover:border-success/60">
                      <Icon className="size-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-fg">{node.label}</p>
                      <p className="truncate text-[10.5px] text-muted">{node.sub}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Mobile Responsive Flow */}
          <div className="relative z-10 mt-10 space-y-4 md:hidden">
            <div className="grid gap-2.5">
              {LEFT_NODES.map((node) => {
                const Icon = node.icon;
                return (
                  <div
                    key={node.id}
                    className="flex items-center gap-3 rounded-[12px] border border-line bg-bg-soft px-3.5 py-2.5"
                  >
                    <Icon className="size-4 shrink-0 text-accent-text" />
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-fg">{node.label}</p>
                      <p className="truncate text-[10.5px] text-muted">{node.sub}</p>
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="flex justify-center py-1">
              <div className="inline-flex items-center gap-2 rounded-full border border-accent/50 bg-accent px-4 py-2 text-xs font-semibold text-accent-ink shadow-sm">
                <TemperLogoMark />
                <span>Temper Onchain Risk Firewall</span>
              </div>
            </div>
            <div className="grid gap-2.5">
              {RIGHT_NODES.map((node) => {
                const Icon = node.icon;
                return (
                  <div
                    key={node.id}
                    className="flex items-center gap-3 rounded-[12px] border border-line bg-bg-soft px-3.5 py-2.5"
                  >
                    <Icon className="size-4 shrink-0 text-success" />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-fg">{node.label}</p>
                      <p className="truncate text-[10.5px] text-muted">{node.sub}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      <style jsx>{`
        @keyframes temper-beam-slide {
          0% {
            stroke-dashoffset: 100;
          }
          100% {
            stroke-dashoffset: -18;
          }
        }
        @media (prefers-reduced-motion: reduce) {
          path[style*="temper-beam-slide"] {
            animation: none !important;
            opacity: 0;
          }
        }
      `}</style>
    </section>
  );
}
