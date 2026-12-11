"use client";

import { RangeSlider } from "@/components/motion/range-slider";

export interface SteppedRangeSliderProps {
  id?: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  /** Retained for backwards compatibility; BeUI RangeSlider renders a dot at each step (<= 50 steps). */
  tickCount?: number;
  onChange: (nextValue: number) => void;
  label?: string;
  formatValue?: (val: number) => string;
  tone?: "accent" | "warn" | "danger";
  sound?: boolean;
  disabled?: boolean;
  className?: string;
}

/**
 * Temper wrapper around the exact BeUI Stepped Range Slider (`beui.dev/components/motion/range-slider/stepped`).
 */
export function SteppedRangeSlider({
  id,
  value,
  min,
  max,
  step = 1,
  onChange,
  label,
  formatValue,
  tone = "accent",
  sound = true,
  disabled = false,
  className,
}: SteppedRangeSliderProps) {
  return (
    <RangeSlider
      id={id}
      value={value}
      min={min}
      max={max}
      step={step}
      onValueChange={onChange}
      aria-label={label}
      formatValueText={formatValue}
      tone={tone}
      sound={sound}
      disabled={disabled}
      showTicks
      className={className}
    />
  );
}
