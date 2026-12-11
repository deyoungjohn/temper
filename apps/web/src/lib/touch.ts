"use client";

import type { PointerEvent as ReactPointerEvent } from "react";

// Adapted from beui.dev (lib/touch.ts)
export const TOUCH_GESTURE_CLASS = "select-none touch-none";

export function capturePointer(
  el: Element | null | undefined,
  pointerId: number
): void {
  try {
    el?.setPointerCapture(pointerId);
  } catch {
    // Ignore synthetic/non-capturable pointer events
  }
}

export function releasePointer(
  el: Element | null | undefined,
  pointerId: number
): void {
  try {
    if (el?.hasPointerCapture(pointerId)) {
      el.releasePointerCapture(pointerId);
    }
  } catch {
    // Ignore release errors
  }
}

export type SliderPointerEvent = ReactPointerEvent<HTMLDivElement>;
