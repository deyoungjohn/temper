"use client";

// Adapted from beui.dev/components/motion/range-slider/stepped (lib/hooks/use-slider.ts)
import {
  type KeyboardEvent,
  type PointerEvent,
  useCallback,
  useRef,
  useState,
} from "react";
import { useSound } from "@/lib/sound";
import { tickSound } from "@/lib/sounds/tick";
import { capturePointer, releasePointer } from "@/lib/touch";

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/**
 * Nearest legal value on [min, max] for the given step. max counts as a
 * candidate when the step does not divide the range, so a pointer near the end
 * does not snap back onto the last whole step.
 */
export function snapSliderValue(
  next: number,
  min: number,
  max: number,
  step: number
): number {
  if (!(max > min)) return min;
  if (!(step > 0)) return clamp(next, min, max);
  const whole = Math.floor(Number(((max - min) / step).toFixed(6)));
  const lastWhole = Number((min + whole * step).toFixed(6));
  const clamped = clamp(next, min, max);
  const rawSteps = Math.round((clamped - min) / step);
  const candidate = Number(clamp(min + rawSteps * step, min, lastWhole).toFixed(6));
  if (lastWhole < max && Math.abs(clamped - max) < Math.abs(clamped - candidate)) {
    return max;
  }
  return candidate;
}

export interface SliderOptions {
  id?: string;
  value?: number;
  defaultValue?: number;
  min?: number;
  max?: number;
  step?: number;
  disabled?: boolean;
  sound?: boolean;
  "aria-label"?: string;
  formatValueText?: (value: number) => string;
  onValueChange?: (value: number) => void;
  onValueCommit?: (value: number) => void;
}

export function useSlider({
  id,
  value,
  defaultValue,
  min = 0,
  max = 100,
  step = 1,
  disabled = false,
  sound = true,
  "aria-label": ariaLabel,
  formatValueText,
  onValueChange,
  onValueCommit,
}: SliderOptions) {
  const isControlled = value !== undefined;
  const [internal, setInternal] = useState(() =>
    snapSliderValue(defaultValue ?? min, min, max, step)
  );
  const current = clamp(isControlled ? value : internal, min, max);
  const currentRef = useRef(current);
  currentRef.current = current;

  const trackRef = useRef<HTMLDivElement | null>(null);
  const [dragging, setDragging] = useState(false);
  const draggingRef = useRef(false);
  const playTick = useSound(tickSound, { enabled: sound });

  const span = Math.max(1e-9, max - min);
  const percent = clamp(((current - min) / span) * 100, 0, 100);

  const commit = useCallback(
    (nextRaw: number) => {
      if (disabled) return;
      const snapped = snapSliderValue(nextRaw, min, max, step);
      if (snapped === currentRef.current) return;
      currentRef.current = snapped;
      if (!isControlled) setInternal(snapped);
      playTick();
      onValueChange?.(snapped);
    },
    [disabled, min, max, step, isControlled, playTick, onValueChange]
  );

  const valueFromClientX = useCallback(
    (clientX: number) => {
      const rect = trackRef.current?.getBoundingClientRect();
      if (!rect || rect.width <= 0) return currentRef.current;
      // Inner travel matches the 10px inset path of the ticks and thumb center
      const inset = 10;
      const innerWidth = Math.max(1, rect.width - inset * 2);
      const ratio = clamp((clientX - rect.left - inset) / innerWidth, 0, 1);
      return min + ratio * (max - min);
    },
    [min, max]
  );

  const onPointerDown = useCallback(
    (e: PointerEvent<HTMLDivElement>) => {
      if (disabled || (e.pointerType === "mouse" && e.button !== 0)) return;
      e.preventDefault();
      capturePointer(e.currentTarget, e.pointerId);
      draggingRef.current = true;
      setDragging(true);
      e.currentTarget.focus({ preventScroll: true });
      commit(valueFromClientX(e.clientX));
    },
    [disabled, commit, valueFromClientX]
  );

  const onPointerMove = useCallback(
    (e: PointerEvent<HTMLDivElement>) => {
      if (!draggingRef.current || disabled) return;
      commit(valueFromClientX(e.clientX));
    },
    [disabled, commit, valueFromClientX]
  );

  const finishDrag = useCallback(
    (e: PointerEvent<HTMLDivElement>) => {
      if (!draggingRef.current) return;
      releasePointer(e.currentTarget, e.pointerId);
      draggingRef.current = false;
      setDragging(false);
      onValueCommit?.(currentRef.current);
    },
    [onValueCommit]
  );

  const onKeyDown = useCallback(
    (e: KeyboardEvent<HTMLDivElement>) => {
      if (disabled) return;
      const jump = step * 10;
      switch (e.key) {
        case "ArrowRight":
        case "ArrowUp":
          e.preventDefault();
          commit(currentRef.current + step);
          break;
        case "ArrowLeft":
        case "ArrowDown":
          e.preventDefault();
          commit(currentRef.current - step);
          break;
        case "PageUp":
          e.preventDefault();
          commit(currentRef.current + jump);
          break;
        case "PageDown":
          e.preventDefault();
          commit(currentRef.current - jump);
          break;
        case "Home":
          e.preventDefault();
          commit(min);
          break;
        case "End":
          e.preventDefault();
          commit(max);
          break;
      }
    },
    [disabled, step, min, max, commit]
  );

  return {
    current,
    percent,
    dragging,
    min,
    max,
    step,
    commit,
    trackProps: {
      ref: trackRef,
      onPointerDown,
      onPointerMove,
      onPointerUp: finishDrag,
      onPointerCancel: finishDrag,
      onKeyDown,
      id,
      role: "slider" as const,
      tabIndex: disabled ? -1 : 0,
      "aria-label": ariaLabel,
      "aria-valuemin": min,
      "aria-valuemax": max,
      "aria-valuenow": current,
      "aria-valuetext": formatValueText ? formatValueText(current) : String(current),
      "aria-disabled": disabled || undefined,
    },
    sliderProps: {
      "aria-hidden": true as const,
    },
  };
}
