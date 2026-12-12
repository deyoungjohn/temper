"use client";

import { useEffect, useState } from "react";
import { Volume2, VolumeX } from "lucide-react";
import { MorphSelect } from "@/components/motion/morph-select";
import {
  DEFAULT_USER_PREFERENCES,
  loadUserPreferences,
  saveUserPreferences,
  subscribeUserPreferences,
  type SavedExecutionMode,
  type SavedSlippageCap,
  type UserPreferences,
} from "@/lib/preferences";
import { playTabTick } from "@/lib/sound";
import { cn } from "@/lib/utils";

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
  const [prefs, setPrefs] = useState<UserPreferences>(DEFAULT_USER_PREFERENCES);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    setPrefs(loadUserPreferences());
    setHydrated(true);
    return subscribeUserPreferences(setPrefs);
  }, []);

  const handleExecModeChange = (value: string) => {
    const mode: SavedExecutionMode = value === "auto" ? "auto" : "ask";
    setPrefs(saveUserPreferences({ executionMode: mode }));
  };

  const handleSlippageChange = (value: string) => {
    const cap: SavedSlippageCap =
      value === "25" || value === "50" || value === "75" ? value : "50";
    setPrefs(saveUserPreferences({ defaultSlippageBps: cap }));
  };

  const handleToggleSound = () => {
    const nextSound = !prefs.soundEnabled;
    const updated = saveUserPreferences({ soundEnabled: nextSound });
    setPrefs(updated);
    if (nextSound) {
      playTabTick(true);
    }
  };

  return (
    <div className="space-y-4">
      <div className="grid gap-4 md:grid-cols-2">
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
            value={prefs.executionMode}
            onValueChange={handleExecModeChange}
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
            value={prefs.defaultSlippageBps}
            onValueChange={handleSlippageChange}
            aria-label="Default slippage cap"
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-4 rounded-control border border-line bg-surface-2/50 p-4">
        <div className="flex items-start gap-3">
          <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-control border border-line bg-surface text-muted">
            {prefs.soundEnabled ? (
              <Volume2 className="size-4 text-accent" aria-hidden="true" />
            ) : (
              <VolumeX className="size-4 text-muted" aria-hidden="true" />
            )}
          </span>
          <div className="space-y-0.5">
            <div className="text-xs font-semibold text-fg">UI Sound Effects</div>
            <p className="text-xs text-muted">
              Play subtle tactile click feedback on tabs, sliders, and controls.
            </p>
          </div>
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={prefs.soundEnabled}
          aria-label="Toggle UI sound effects"
          disabled={!hydrated}
          onClick={handleToggleSound}
          className={cn(
            "relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50",
            prefs.soundEnabled
              ? "border-accent bg-accent"
              : "border-line bg-surface"
          )}
        >
          <span
            className={cn(
              "inline-block size-5 rounded-full bg-white shadow-sm transition-transform",
              prefs.soundEnabled ? "translate-x-6" : "translate-x-1"
            )}
          />
        </button>
      </div>
    </div>
  );
}
