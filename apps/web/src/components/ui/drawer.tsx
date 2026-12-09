"use client";

import { X } from "lucide-react";
import { AnimatePresence, MotionConfig } from "motion/react";
import * as m from "motion/react-m";
import { type ReactNode, useEffect, useRef } from "react";
import { BACKDROP_MOTION, DRAWER_MOTION } from "@/components/ui/motion";
import { cn } from "@/lib/utils";

const WIDE_QUERY = "(min-width: 48rem)";

export function Drawer({
  open,
  onClose,
  label,
  className = "",
  children,
}: {
  open: boolean;
  onClose: () => void;
  label: string;
  className?: string;
  children: ReactNode;
}) {
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    const wide = window.matchMedia(WIDE_QUERY);
    if (wide.matches) closeRef.current();
    const onChange = (event: MediaQueryListEvent) => {
      if (event.matches) closeRef.current();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeRef.current();
    };
    wide.addEventListener("change", onChange);
    document.addEventListener("keydown", onKey);
    return () => {
      wide.removeEventListener("change", onChange);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <MotionConfig reducedMotion="user">
      <AnimatePresence>
        {open ? (
          <div
            className="fixed inset-0 z-50 flex md:hidden"
            role="dialog"
            aria-modal="true"
            aria-label={label}
          >
            <m.div
              {...BACKDROP_MOTION}
              aria-hidden="true"
              className="absolute inset-0 bg-scrim"
              onClick={onClose}
            />
            <m.div
              {...DRAWER_MOTION}
              className={cn(
                "relative m-3 flex w-[min(300px,calc(100vw-1.5rem))] flex-col gap-4 rounded-card border border-line bg-surface p-3 shadow-[0_12px_40px_-12px_rgb(0_0_0/0.35)]",
                className
              )}
            >
              <button
                type="button"
                onClick={onClose}
                aria-label="Close menu"
                className="absolute right-3 top-3.5 grid size-8 place-items-center rounded-[8px] text-muted hover:bg-surface-2 hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fg/30"
              >
                <X className="size-4" />
              </button>
              {children}
            </m.div>
          </div>
        ) : null}
      </AnimatePresence>
    </MotionConfig>
  );
}
