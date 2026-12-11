"use client";

import { useState } from "react";
import { MorphSelect } from "@/components/motion/morph-select";
import { ThemeToggle } from "@/components/motion/theme-toggle";

const EXECUTION_MODES = [
  { value: "ask", label: "Ask — Confirm every Jupiter Swap V1 quote" },
  { value: "auto", label: "Auto — Route within Firewall limits" },
];

const SLIPPAGE_PRESETS = [
  { value: "25", label: "25 bps (Strict)" },
  { value: "50", label: "50 bps (Balanced)" },
  { value: "75", label: "75 bps (Max Firewall Cap)" },
];

export function SettingsPanel() {
  const [execMode, setExecMode] = useState("ask");
  const [slippageBps, setSlippageBps] = useState("50");

  return (
    <div className="space-y-5">
      <div className="grid gap-5 md:grid-cols-2">
        <div className="flex min-w-0 flex-col justify-between gap-3 rounded-control border border-line bg-surface-2/50 p-4">
          <div className="space-y-1.5">
            <div className="text-xs font-semibold text-fg">Execution Mode</div>
            <p className="text-xs leading-relaxed text-muted">
              Choose whether Temper pauses for manual confirmation on every passing quote.
            </p>
          </div>
          <MorphSelect
            className="w-full"
            options={EXECUTION_MODES}
            value={execMode}
            onValueChange={setExecMode}
            aria-label="Execution mode"
          />
        </div>

        <div className="flex min-w-0 flex-col justify-between gap-3 rounded-control border border-line bg-surface-2/50 p-4">
          <div className="space-y-1.5">
            <div className="text-xs font-semibold text-fg">Default Slippage Cap</div>
            <p className="text-xs leading-relaxed text-muted">
              Applied to CLMM depth impact and Jupiter Swap V1 route simulation.
            </p>
          </div>
          <MorphSelect
            className="w-full"
            options={SLIPPAGE_PRESETS}
            value={slippageBps}
            onValueChange={setSlippageBps}
            aria-label="Default slippage cap"
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-4 rounded-control border border-line bg-surface-2/50 p-4">
        <div className="space-y-1">
          <div className="text-xs font-semibold text-fg">Appearance</div>
          <p className="text-xs text-muted">
            Toggle obsidian dark and porcelain light themes with rectangle transition.
          </p>
        </div>
        <ThemeToggle
          showLabel
          className="w-auto shrink-0 justify-center px-4 text-fg"
        />
      </div>
    </div>
  );
}
