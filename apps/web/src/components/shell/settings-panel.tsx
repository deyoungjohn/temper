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
        <div className="min-w-0 space-y-2 rounded-control border border-line bg-surface-2/50 p-4">
          <div className="text-xs font-semibold text-fg">Execution Mode</div>
          <p className="text-xs text-muted">
            Choose whether Temper pauses for manual confirmation on every passing quote.
          </p>
          <div className="pt-1">
            <MorphSelect
              className="w-full"
              options={EXECUTION_MODES}
              value={execMode}
              onValueChange={setExecMode}
              aria-label="Execution mode"
            />
          </div>
        </div>

        <div className="min-w-0 space-y-2 rounded-control border border-line bg-surface-2/50 p-4">
          <div className="text-xs font-semibold text-fg">Default Slippage Cap</div>
          <p className="text-xs text-muted">
            Applied to CLMM depth impact and Jupiter Swap V1 route simulation.
          </p>
          <div className="pt-1">
            <MorphSelect
              className="w-full"
              options={SLIPPAGE_PRESETS}
              value={slippageBps}
              onValueChange={setSlippageBps}
              aria-label="Default slippage cap"
            />
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-4 rounded-control border border-line bg-surface-2/50 p-4">
        <div>
          <div className="text-xs font-semibold text-fg">Appearance</div>
          <p className="text-xs text-muted">
            Toggle neutral monochrome light and dark modes with rectangle transition.
          </p>
        </div>
        <ThemeToggle showLabel />
      </div>
    </div>
  );
}
