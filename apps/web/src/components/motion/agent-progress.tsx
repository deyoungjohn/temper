"use client";

import { useEffect, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { cn } from "@/lib/utils";
import { EASE_IN_OUT } from "@/lib/ease";

export interface AgentProgressProps {
  /** Label shown beside the 3x3 churning grid (defaults to "Churning"). */
  label?: string;
  /** Compact inline layout for tight KPI cards and status bars. */
  compact?: boolean;
  /** Whether to show the live tabular elapsed seconds counter. */
  showTimer?: boolean;
  className?: string;
}

const GRID_CELLS: ReadonlyArray<{ delay: number }> = [
  { delay: 0 },
  { delay: 0.14 },
  { delay: 0.28 },
  { delay: 0.42 },
  { delay: 0.56 },
  { delay: 0.7 },
  { delay: 0.84 },
  { delay: 0.98 },
  { delay: 1.12 },
];

/**
 * BeUI AgentProgress 3x3 churning loader adapted to Temper's Inter-only
 * typography system (tabular-nums, zero monospace).
 */
export function AgentProgress({
  label = "Churning",
  compact = false,
  showTimer = true,
  className,
}: AgentProgressProps) {
  const reduce = useReducedMotion();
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
          "grid shrink-0 grid-cols-3 gap-[2px] text-accent",
          compact ? "size-4" : "size-5"
        )}
      >
        {GRID_CELLS.map(({ delay }, idx) => (
          <motion.span
            key={idx}
            className="rounded-[1px] bg-current"
            animate={
              reduce
                ? { opacity: [0.35, 0.8, 0.35] }
                : { opacity: [0.28, 1, 0.28], scale: [0.72, 1, 0.72] }
            }
            transition={{
              duration: 1.55,
              ease: EASE_IN_OUT,
              repeat: Infinity,
              delay,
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
