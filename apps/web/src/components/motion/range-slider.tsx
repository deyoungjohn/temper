"use client";

// Adapted verbatim from beui.dev/components/motion/range-slider/stepped
import {
  motion,
  useMotionValue,
  useReducedMotion,
  useSpring,
  useTransform,
} from "motion/react";
import { useEffect, useLayoutEffect, useState } from "react";
import { SPRING_GLIDE } from "@/lib/ease";
import { type SliderOptions, useSlider } from "@/lib/hooks/use-slider";
import { TOUCH_GESTURE_CLASS } from "@/lib/touch";
import { cn } from "@/lib/utils";

// Bouncy grab feedback for the thumb scale only.
const SPRING_BOUNCY = {
  type: "spring",
  stiffness: 500,
  damping: 14,
  mass: 0.7,
} as const;

export interface RangeSliderProps extends SliderOptions {
  /** Render a tick dot at each step. */
  showTicks?: boolean;
  /** Semantic tone for risk/threshold sliders. */
  tone?: "accent" | "warn" | "danger";
  /** Classes merged onto the slider track. */
  className?: string;
}

export function RangeSlider({
  showTicks = true,
  tone = "accent",
  className,
  ...options
}: RangeSliderProps) {
  const reduce = useReducedMotion();
  const { percent, dragging, min, max, step, trackProps, sliderProps } =
    useSlider(options);
  const [trackWidth, setTrackWidth] = useState(292);

  useLayoutEffect(() => {
    const track = trackProps.ref.current;
    if (!track) return;
    const measure = () => {
      const width = track.getBoundingClientRect().width;
      if (width > 0) setTrackWidth(width);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(track);
    return () => observer.disconnect();
  }, [trackProps.ref]);

  // Spring-smoothed position drives both the thumb and the fill.
  const target = useMotionValue(percent);
  useEffect(() => {
    target.set(percent);
  }, [percent, target]);
  const smooth = useSpring(target, SPRING_GLIDE);
  const pos = reduce ? target : smooth;

  // The 4px bar handle starts 8px inside the track (center at 10px), matching
  // the 10px inset tick path at both ends.
  const thumbX = useTransform(
    pos,
    (p) => 8 + (Math.max(0, trackWidth - 20) * p) / 100
  );

  // Match BeUI InlineSlider: translate a full-size fill inside the 2px inset
  // clip so its rounded corner never stretches.
  const fillX = useTransform(pos, (p) =>
    p >= 100 ? "0%" : `calc(${p - 100}% + ${14 - 0.16 * p}px)`
  );

  // Floor rather than round, so a range the step does not divide stops its
  // dots at the last whole step instead of drawing one past max.
  const steps = Math.floor(Number(((max - min) / step).toFixed(6)));
  const ticks =
    showTicks && steps > 0 && steps <= 50
      ? Array.from({ length: steps + 1 }, (_, i) =>
          Number((min + i * step).toFixed(6))
        )
      : [];

  const fillBg =
    tone === "danger"
      ? "bg-danger/20"
      : tone === "warn"
        ? "bg-warn/20"
        : "bg-accent/20";

  const handleBg =
    tone === "danger"
      ? "bg-danger"
      : tone === "warn"
        ? "bg-warn"
        : "bg-accent";

  const focusRing =
    tone === "danger"
      ? "focus-visible:ring-danger/40"
      : tone === "warn"
        ? "focus-visible:ring-warn/40"
        : "focus-visible:ring-accent/40";

  return (
    <div
      {...trackProps}
      className={cn(
        "relative flex h-10 w-full touch-none items-center overflow-hidden rounded-lg border border-line bg-surface-2 outline-none focus-visible:ring-2",
        focusRing,
        TOUCH_GESTURE_CLASS,
        options.disabled
          ? "pointer-events-none opacity-50"
          : "cursor-grab active:cursor-grabbing",
        className
      )}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-[2px] inset-y-0 overflow-hidden rounded-lg"
      >
        <motion.div
          className={cn("absolute inset-0 rounded-lg", fillBg)}
          style={{ x: fillX }}
        />
      </div>

      {/* Tick centres follow the same 10px inset path as the handle centre. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-[10px] inset-y-0"
      >
        {ticks.map((t) => {
          const tp = ((t - min) / (max - min)) * 100;
          return (
            <div
              key={t}
              style={{ left: `${tp}%` }}
              className="absolute top-1/2 size-1 -translate-x-1/2 -translate-y-1/2 rounded-full bg-fg/25"
            />
          );
        })}
      </div>

      {/* Vertical-bar pill thumb that glides on SPRING_GLIDE and stretches on SPRING_BOUNCY while held. */}
      <motion.div
        {...sliderProps}
        style={{ x: thumbX }}
        animate={reduce ? undefined : { scaleY: dragging ? 1.12 : 1, scaleX: dragging ? 1.25 : 1 }}
        transition={SPRING_BOUNCY}
        className={cn(
          "pointer-events-none absolute left-0 top-1/2 -mt-3.5 h-7 w-1 rounded-full shadow-sm",
          handleBg
        )}
      />
    </div>
  );
}
