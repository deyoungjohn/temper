"use client";

// Adapted from beui.dev/components/motion/select/morph
import { Check, ChevronDown } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect, useId, useRef, useState } from "react";
import { EASE_OUT } from "@/components/ui/motion";
import { playSelectTick } from "@/lib/sound";
import { cn } from "@/lib/utils";

export interface MorphSelectOption {
  value: string;
  label: string;
  description?: string;
  badge?: string;
}

export function MorphSelect({
  value,
  onValueChange,
  options,
  label,
  placeholder = "Select...",
  sound = true,
  className,
  align = "left",
}: {
  value: string;
  onValueChange: (value: string) => void;
  options: MorphSelectOption[];
  label?: string;
  placeholder?: string;
  sound?: boolean;
  className?: string;
  align?: "left" | "right";
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const id = useId();
  const reduce = useReducedMotion();

  const selected = options.find((o) => o.value === value);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const handleSelect = (nextVal: string) => {
    if (nextVal !== value) {
      playSelectTick(sound);
      onValueChange(nextVal);
    }
    setOpen(false);
  };

  return (
    <div ref={rootRef} className={cn("relative inline-block max-w-full text-left", className)}>
      {label ? (
        <span className="mb-1 block text-[11px] font-medium uppercase tracking-wider text-muted">
          {label}
        </span>
      ) : null}

      <motion.button
        type="button"
        layout="position"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={`${id}-listbox`}
        onClick={() => {
          playSelectTick(sound);
          setOpen((prev) => !prev);
        }}
        className={cn(
          "inline-flex h-9 w-full items-center justify-between gap-2 rounded-control border border-line bg-surface px-3 text-xs font-medium text-fg shadow-card transition-colors hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fg/30",
          open && "border-fg/30 bg-surface-2"
        )}
      >
        <span className="truncate">{selected?.label ?? placeholder}</span>
        <ChevronDown
          className={cn(
            "size-3.5 shrink-0 text-muted transition-transform duration-200",
            open && "rotate-180 text-fg"
          )}
        />
      </motion.button>

      <AnimatePresence>
        {open ? (
          <motion.div
            id={`${id}-listbox`}
            role="listbox"
            initial={
              reduce
                ? { opacity: 0 }
                : { opacity: 0, scale: 0.94, y: -4, filter: "blur(4px)" }
            }
            animate={
              reduce
                ? { opacity: 1 }
                : { opacity: 1, scale: 1, y: 0, filter: "blur(0px)" }
            }
            exit={
              reduce
                ? { opacity: 0 }
                : { opacity: 0, scale: 0.96, y: -4, filter: "blur(2px)" }
            }
            transition={{ duration: 0.18, ease: EASE_OUT }}
            style={{ transformOrigin: align === "right" ? "top right" : "top left" }}
            className={cn(
              "absolute z-50 mt-1.5 min-w-full max-w-[min(320px,calc(100vw-2rem))] overflow-hidden rounded-[14px] border border-line bg-surface p-1 shadow-[0_14px_36px_-10px_rgb(0_0_0/0.35)]",
              align === "right" ? "right-0" : "left-0"
            )}
          >
            <div className="max-h-64 overflow-y-auto [scrollbar-width:none]">
              {options.map((opt) => {
                const isSelected = opt.value === value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => handleSelect(opt.value)}
                    className={cn(
                      "flex w-full items-center justify-between gap-2 rounded-[10px] px-2.5 py-2 text-left text-xs transition-colors",
                      isSelected
                        ? "bg-accent text-accent-ink font-medium"
                        : "text-fg hover:bg-surface-2"
                    )}
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block truncate">{opt.label}</span>
                      {opt.description ? (
                        <span
                          className={cn(
                            "block truncate text-[11px]",
                            isSelected ? "text-accent-ink/75" : "text-muted"
                          )}
                        >
                          {opt.description}
                        </span>
                      ) : null}
                    </span>
                    <span className="flex shrink-0 items-center gap-1.5">
                      {opt.badge ? (
                        <span
                          className={cn(
                            "rounded px-1.5 py-0.5 text-[10px] font-medium",
                            isSelected
                              ? "bg-accent-ink/15 text-accent-ink"
                              : "bg-surface-2 text-muted"
                          )}
                        >
                          {opt.badge}
                        </span>
                      ) : null}
                      {isSelected ? <Check className="size-3.5" /> : null}
                    </span>
                  </button>
                );
              })}
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
