"use client";

import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

export interface AgentProgressProps {
  /** Label shown beside the 3x3 churning grid (defaults to "Churning"). */
  label?: string;
  /** Compact inline layout for tight KPI cards and status bars. */
  compact?: boolean;
  /** Whether to show the live tabular elapsed seconds counter. */
  showTimer?: boolean;
  className?: string;
}

const GRID_CELL_DELAYS_MS: ReadonlyArray<number> = [
  0, 120, 240,
  120, 240, 360,
  240, 360, 480,
];

/**
 * BeUI AgentProgress 3x3 churning loader adapted to Temper's Inter-only
 * typography system (tabular-nums, zero monospace).
 * Uses GPU-composited CSS @keyframes on block-level cells so it animates
 * reliably across all browsers without inline-span transform stalls.
 */
export function AgentProgress({
  label = "Churning",
  compact = false,
  showTimer = true,
  className,
}: AgentProgressProps) {
  const [elapsedMs, setElapsedMs] = useState(0);

  useEffect(() => {
    if (!showTimer) return;
    const start = Date.now();
    const id = setInterval(() => {
      setElapsedMs(Date.now() - start);
    }, 100);
    return () => clearInterval(id);
  }, [showTimer]);

  const totalSec = elapsedMs / 1000;
  const mins = Math.floor(totalSec / 60);
  const rem = totalSec - mins * 60;
  const formattedTime = mins > 0 ? `${mins}m ${rem.toFixed(1)}s` : `${rem.toFixed(1)}s`;

  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        "inline-flex items-center text-muted",
        compact ? "gap-2 text-xs" : "gap-2.5 text-sm",
        className
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "grid shrink-0 grid-cols-3 grid-rows-3 gap-[2px] text-accent",
          compact ? "size-4" : "size-5"
        )}
      >
        {GRID_CELL_DELAYS_MS.map((delayMs, idx) => (
          <span
            key={idx}
            className="block h-full w-full rounded-[1.5px] bg-current"
            style={{
              animation: "temper-dot-churn 1.15s ease-in-out infinite",
              animationDelay: `${delayMs}ms`,
            }}
          />
        ))}
      </span>
      <span className="font-medium text-fg">{label}</span>
      {showTimer ? (
        <span className="tabular-nums text-[11px] font-caption text-muted">
          {formattedTime}
        </span>
      ) : null}
    </div>
  );
}
