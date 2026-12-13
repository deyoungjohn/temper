"use client";

import { X } from "lucide-react";
import { AnimatePresence, MotionConfig } from "motion/react";
import * as m from "motion/react-m";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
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
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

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
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    wide.addEventListener("change", onChange);
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      wide.removeEventListener("change", onChange);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (!mounted) return null;

  return createPortal(
    <MotionConfig reducedMotion="user">
      <AnimatePresence>
        {open ? (
          <div
            className="fixed inset-0 z-[80] flex md:hidden"
            role="dialog"
            aria-modal="true"
            aria-label={label}
          >
            <m.div
              {...BACKDROP_MOTION}
              aria-hidden="true"
              className="fixed inset-0 bg-black/70 backdrop-blur-sm"
              onClick={onClose}
            />
            <m.div
              {...DRAWER_MOTION}
              className={cn(
                "relative z-10 m-3 flex h-[calc(100dvh-1.5rem)] w-[min(300px,calc(100vw-1.5rem))] flex-col gap-4 overflow-hidden rounded-card border border-line bg-surface p-3 shadow-[0_24px_64px_rgb(0_0_0/0.65)]",
                className
              )}
            >
              <button
                type="button"
                onClick={onClose}
                aria-label="Close menu"
                className="absolute right-3 top-3.5 z-10 grid size-8 place-items-center rounded-[8px] text-muted hover:bg-surface-2 hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fg/30"
              >
                <X className="size-4" />
              </button>
              {children}
            </m.div>
          </div>
        ) : null}
      </AnimatePresence>
    </MotionConfig>,
    document.body
  );
}
