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
  // Keep dot spacing spacious (~15-25 dots) on dense ranges so dots never crowd.
  const steps = Math.floor(Number(((max - min) / step).toFixed(6)));
  const tickStride = steps > 24 ? Math.ceil(steps / 20) : 1;
  const ticks =
    showTicks && steps > 0 && steps <= 50
      ? Array.from({ length: steps + 1 }, (_, i) =>
          Number((min + i * step).toFixed(6))
        ).filter((_, i, arr) => i % tickStride === 0 || i === arr.length - 1)
      : [];

  // Use color-mix() directly against hex CSS variables because Tailwind v3
  // slash-opacity modifiers (e.g. bg-accent/20) emit invalid rgb(var(--accent) / 0.2).
  const fillColor =
    tone === "danger"
      ? "color-mix(in srgb, var(--danger) 24%, transparent)"
      : tone === "warn"
        ? "color-mix(in srgb, var(--warn) 24%, transparent)"
        : "color-mix(in srgb, var(--accent) 22%, transparent)";

  const tickColor = "color-mix(in srgb, var(--text) 34%, transparent)";

  const handleBg =
    tone === "danger"
      ? "bg-danger"
      : tone === "warn"
        ? "bg-warn"
        : "bg-accent";

  const focusRing =
    tone === "danger"
      ? "focus-visible:ring-danger"
      : tone === "warn"
        ? "focus-visible:ring-warn"
        : "focus-visible:ring-accent";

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
        className="pointer-events-none absolute inset-x-[2px] inset-y-[2px] overflow-hidden rounded-[6px]"
      >
        <motion.div
          className="absolute inset-0 rounded-[6px]"
          style={{ x: fillX, backgroundColor: fillColor }}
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
              style={{ left: `${tp}%`, backgroundColor: tickColor }}
              className="absolute top-1/2 size-1 -translate-x-1/2 -translate-y-1/2 rounded-full"
            />
          );
        })}
      </div>

      {/* Vertical-bar pill thumb that glides on SPRING_GLIDE and stretches on SPRING_BOUNCY while held. */}
      <motion.div
        {...sliderProps}
        style={{ x: thumbX }}
        animate={
          reduce
            ? undefined
            : { scaleY: dragging ? 1.12 : 1, scaleX: dragging ? 1.25 : 1 }
        }
        transition={SPRING_BOUNCY}
        className={cn(
          "pointer-events-none absolute left-0 top-1/2 -mt-3.5 h-7 w-1 rounded-full shadow-sm",
          handleBg
        )}
      />
    </div>
  );
}
