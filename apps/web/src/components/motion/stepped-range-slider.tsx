"use client";

import * as m from "motion/react-m";
import { useCallback, useId, useMemo, useRef, useState } from "react";
import { playTabTick } from "@/lib/sound";
import { cn } from "@/lib/utils";

export interface SteppedRangeSliderProps {
  id?: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  /** Optional explicit tick count for visual step notches (default auto-computed, 5–11 notches). */
  tickCount?: number;
  onChange: (nextValue: number) => void;
  label?: string;
  formatValue?: (val: number) => string;
  tone?: "accent" | "warn" | "danger";
  sound?: boolean;
  disabled?: boolean;
  className?: string;
}

function clampAndSnap(raw: number, min: number, max: number, step: number): number {
  const clamped = Math.min(max, Math.max(min, raw));
  const snapped = Math.round((clamped - min) / step) * step + min;
  // Avoid floating-point drift
  const decimals = step.toString().includes(".") ? step.toString().split(".")[1]!.length : 0;
  return Number(Math.min(max, Math.max(min, snapped)).toFixed(decimals));
}

export function SteppedRangeSlider({
  id,
  value,
  min,
  max,
  step = 1,
  tickCount,
  onChange,
  label,
  formatValue,
  tone = "accent",
  sound = true,
  disabled = false,
  className,
}: SteppedRangeSliderProps) {
  const autoId = useId();
  const sliderId = id ?? autoId;
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [dragging, setDragging] = useState(false);

  const safeSpan = Math.max(step, max - min);
  const safeVal = Math.min(max, Math.max(min, value));
  const pct = ((safeVal - min) / safeSpan) * 100;

  const ticks = useMemo(() => {
    const totalSteps = Math.round(safeSpan / step);
    const count =
      tickCount ??
      (totalSteps <= 10 ? Math.max(3, totalSteps + 1) : 9);
    return Array.from({ length: count }, (_, idx) => {
      const ratio = idx / Math.max(1, count - 1);
      return {
        idx,
        pct: ratio * 100,
        active: ratio * 100 <= pct + 0.01,
      };
    });
  }, [safeSpan, step, tickCount, pct]);

  const emitValue = useCallback(
    (next: number) => {
      if (disabled) return;
      const snapped = clampAndSnap(next, min, max, step);
      if (snapped !== safeVal) {
        if (sound) playTabTick();
        onChange(snapped);
      }
    },
    [disabled, min, max, step, safeVal, sound, onChange]
  );

  const updateFromClientX = useCallback(
    (clientX: number) => {
      const rect = trackRef.current?.getBoundingClientRect();
      if (!rect || rect.width <= 0) return;
      const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
      emitValue(min + ratio * safeSpan);
    },
    [emitValue, min, safeSpan]
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (disabled) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
    updateFromClientX(e.clientX);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging || disabled) return;
    updateFromClientX(e.clientX);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    setDragging(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (disabled) return;
    const bigStep = step * Math.max(2, Math.round(safeSpan / step / 10));
    switch (e.key) {
      case "ArrowRight":
      case "ArrowUp":
        e.preventDefault();
        emitValue(safeVal + step);
        break;
      case "ArrowLeft":
      case "ArrowDown":
        e.preventDefault();
        emitValue(safeVal - step);
        break;
      case "PageUp":
        e.preventDefault();
        emitValue(safeVal + bigStep);
        break;
      case "PageDown":
        e.preventDefault();
        emitValue(safeVal - bigStep);
        break;
      case "Home":
        e.preventDefault();
        emitValue(min);
        break;
      case "End":
        e.preventDefault();
        emitValue(max);
        break;
    }
  };

  const fillClass =
    tone === "danger"
      ? "bg-danger"
      : tone === "warn"
        ? "bg-warn"
        : "bg-accent";
  const ringClass =
    tone === "danger"
      ? "border-danger ring-danger/25"
      : tone === "warn"
        ? "border-warn ring-warn/25"
        : "border-accent ring-accent/25";

  return (
    <div className={cn("select-none py-1.5", disabled && "opacity-50", className)}>
      <div
        ref={trackRef}
        id={sliderId}
        role="slider"
        tabIndex={disabled ? -1 : 0}
        aria-label={label}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={safeVal}
        aria-valuetext={formatValue ? formatValue(safeVal) : String(safeVal)}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onKeyDown={handleKeyDown}
        className="group relative flex h-7 w-full cursor-pointer touch-none items-center focus:outline-none"
      >
        {/* Rail */}
        <div className="relative h-1.5 w-full overflow-hidden rounded-full bg-surface-2 ring-1 ring-inset ring-line">
          <m.div
            className={cn("h-full rounded-full", fillClass)}
            initial={false}
            animate={{ width: `${pct}%` }}
            transition={{ type: "spring", stiffness: 520, damping: 36, mass: 0.5 }}
          />
        </div>

        {/* Stepped Detent Notches */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-1/2 flex -translate-y-1/2 items-center justify-between px-[3px]"
        >
          {ticks.map((tick) => (
            <span
              key={tick.idx}
              className={cn(
                "h-2 w-0.5 rounded-full transition-colors duration-150",
                tick.active ? "bg-fg/45" : "bg-line-strong"
              )}
            />
          ))}
        </div>

        {/* Motion Spring Thumb */}
        <m.div
          aria-hidden="true"
          initial={false}
          animate={{
            left: `${pct}%`,
            scale: dragging ? 1.18 : 1,
          }}
          whileHover={{ scale: 1.1 }}
          transition={{ type: "spring", stiffness: 560, damping: 32, mass: 0.45 }}
          style={{ x: "-50%" }}
          className={cn(
            "pointer-events-none absolute top-1/2 grid size-4 -translate-y-1/2 place-items-center rounded-full border-2 bg-bg shadow-sm transition-shadow group-focus-visible:ring-4",
            ringClass,
            dragging && "ring-4"
          )}
        >
          <span className={cn("size-1.5 rounded-full", fillClass)} />
        </m.div>
      </div>
    </div>
  );
}
