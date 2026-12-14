"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Calendar, ChevronLeft, ChevronRight, X } from "lucide-react";
import { cn } from "@/lib/utils";

export interface DateRangeValue {
  /** YYYY-MM-DD (local date) */
  from: string;
  /** YYYY-MM-DD (local date) */
  to?: string;
}

export type QuickRangePresetId = "24h" | "7d" | "30d" | "90d" | "mtd" | "all";

export interface QuickRangePreset {
  id: QuickRangePresetId;
  label: string;
}

export const DEFAULT_QUICK_PRESETS: QuickRangePreset[] = [
  { id: "24h", label: "24h" },
  { id: "7d", label: "7d" },
  { id: "30d", label: "30d" },
  { id: "90d", label: "90d" },
  { id: "mtd", label: "MTD" },
  { id: "all", label: "All" },
];

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

export function toIsoDate(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

export function parseIsoDate(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function resolveQuickPresetRange(
  preset: QuickRangePresetId,
  now: Date = new Date()
): { range: DateRangeValue | null; fromMs: number | null; toMs: number | null } {
  const todayIso = toIsoDate(now);
  const endOfTodayMs = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
    23,
    59,
    59,
    999
  ).getTime();

  if (preset === "all") {
    return { range: null, fromMs: null, toMs: null };
  }
  if (preset === "24h") {
    const start = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    return {
      range: { from: toIsoDate(start), to: todayIso },
      fromMs: start.getTime(),
      toMs: now.getTime(),
    };
  }
  if (preset === "mtd") {
    const start = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
    return {
      range: { from: toIsoDate(start), to: todayIso },
      fromMs: start.getTime(),
      toMs: endOfTodayMs,
    };
  }
  const days = preset === "7d" ? 6 : preset === "30d" ? 29 : 89;
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - days, 0, 0, 0, 0);
  return {
    range: { from: toIsoDate(start), to: todayIso },
    fromMs: start.getTime(),
    toMs: endOfTodayMs,
  };
}

function formatShortDate(iso: string): string {
  const d = parseIsoDate(iso);
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

function formatCompactLabel(range: DateRangeValue | null): string {
  if (!range?.from) return "Select dates";
  const fromStr = parseIsoDate(range.from).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
  if (!range.to || range.to === range.from) {
    return formatShortDate(range.from);
  }
  const toStr = formatShortDate(range.to);
  return `${fromStr} – ${toStr}`;
}

const WEEKDAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];

export interface DateRangePickerProps {
  value: DateRangeValue | null;
  onValueChange: (range: DateRangeValue | null) => void;
  activePreset?: QuickRangePresetId | null;
  onPresetSelect?: (preset: QuickRangePresetId) => void;
  presets?: QuickRangePreset[];
  max?: string;
  className?: string;
}

export function DateRangePicker({
  value,
  onValueChange,
  activePreset = null,
  onPresetSelect,
  presets = DEFAULT_QUICK_PRESETS,
  max,
  className,
}: DateRangePickerProps) {
  const [open, setOpen] = useState(false);
  const [hoveredIso, setHoveredIso] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const maxIso = max ?? toIsoDate(new Date());
  const initialAnchor = value?.to ?? value?.from ?? maxIso;
  const [viewMonth, setViewMonth] = useState<{ year: number; month: number }>(() => {
    const d = parseIsoDate(initialAnchor);
    return { year: d.getFullYear(), month: d.getMonth() };
  });

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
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

  const monthTitle = useMemo(() => {
    const d = new Date(viewMonth.year, viewMonth.month, 1);
    return d.toLocaleDateString("en-US", { month: "long", year: "numeric" });
  }, [viewMonth]);

  const calendarDays = useMemo(() => {
    const firstOfMonth = new Date(viewMonth.year, viewMonth.month, 1);
    const startWeekday = firstOfMonth.getDay();
    const daysInMonth = new Date(viewMonth.year, viewMonth.month + 1, 0).getDate();
    const cells: Array<{ iso: string; day: number; inMonth: boolean }> = [];

    // Leading days from previous month
    const prevMonthLast = new Date(viewMonth.year, viewMonth.month, 0).getDate();
    for (let i = startWeekday - 1; i >= 0; i--) {
      const d = new Date(viewMonth.year, viewMonth.month - 1, prevMonthLast - i);
      cells.push({ iso: toIsoDate(d), day: d.getDate(), inMonth: false });
    }
    // Current month days
    for (let day = 1; day <= daysInMonth; day++) {
      const d = new Date(viewMonth.year, viewMonth.month, day);
      cells.push({ iso: toIsoDate(d), day, inMonth: true });
    }
    // Trailing days to complete 6 rows (42 cells) or 5 rows (35 cells)
    const targetCells = cells.length <= 35 ? 35 : 42;
    let nextDay = 1;
    while (cells.length < targetCells) {
      const d = new Date(viewMonth.year, viewMonth.month + 1, nextDay++);
      cells.push({ iso: toIsoDate(d), day: d.getDate(), inMonth: false });
    }
    return cells;
  }, [viewMonth]);

  const handleDayClick = (iso: string) => {
    if (iso > maxIso) return;
    if (!value?.from || (value.from && value.to)) {
      onValueChange({ from: iso });
      return;
    }
    if (iso < value.from) {
      onValueChange({ from: iso, to: value.from });
    } else {
      onValueChange({ from: value.from, to: iso });
    }
    setOpen(false);
  };

  const shiftMonth = (delta: number) => {
    setViewMonth((prev) => {
      const d = new Date(prev.year, prev.month + delta, 1);
      return { year: d.getFullYear(), month: d.getMonth() };
    });
  };

  const effectiveTo = value?.to ?? (value?.from && hoveredIso && hoveredIso >= value.from ? hoveredIso : value?.from);

  return (
    <div className={cn("flex flex-wrap items-center gap-2", className)}>
      {/* Quick-sort range pills: 24h, 7d, 30d, 90d, MTD, All */}
      {onPresetSelect ? (
        <div
          className="inline-flex flex-wrap items-center gap-1 rounded-control border border-line bg-bg-soft p-1"
          role="group"
          aria-label="Quick date range presets"
        >
          {presets.map((preset) => {
            const isSelected = activePreset === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => onPresetSelect(preset.id)}
                className={cn(
                  "rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors",
                  isSelected
                    ? "bg-accent text-accent-ink shadow-xs"
                    : "text-muted hover:bg-surface-2 hover:text-fg"
                )}
              >
                {preset.label}
              </button>
            );
          })}
        </div>
      ) : null}

      {/* Popover DateRangePicker Trigger + Animated Surface */}
      <div ref={containerRef} className="relative">
        <button
          type="button"
          onClick={() => setOpen((prev) => !prev)}
          aria-expanded={open}
          aria-haspopup="dialog"
          className={cn(
            "inline-flex h-8 items-center gap-2 rounded-control border border-line bg-surface px-3 text-xs font-medium text-fg transition-colors hover:border-line-strong hover:bg-surface-2",
            open && "border-accent/60 ring-2 ring-accent/20"
          )}
        >
          <Calendar className="size-3.5 text-muted" />
          <span className="tabular-nums">{formatCompactLabel(value)}</span>
          {value?.from ? (
            <span
              role="button"
              tabIndex={0}
              aria-label="Clear date range"
              onClick={(e) => {
                e.stopPropagation();
                onValueChange(null);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.stopPropagation();
                  onValueChange(null);
                }
              }}
              className="ml-0.5 rounded p-0.5 text-muted transition-colors hover:bg-bg-soft hover:text-fg"
            >
              <X className="size-3" />
            </span>
          ) : null}
        </button>

        <AnimatePresence>
          {open ? (
            <motion.div
              role="dialog"
              aria-label="Choose a date range"
              initial={{ opacity: 0, y: 6, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 4, scale: 0.97 }}
              transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
              className="absolute right-0 z-50 mt-2 w-[304px] rounded-2xl border border-line bg-surface p-3.5 shadow-2xl"
            >
              {/* Month Header */}
              <div className="mb-3 flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => shiftMonth(-1)}
                  aria-label="Previous month"
                  className="inline-flex size-7 items-center justify-center rounded-lg border border-line bg-bg-soft text-muted transition-colors hover:bg-surface-2 hover:text-fg"
                >
                  <ChevronLeft className="size-4" />
                </button>
                <span className="text-xs font-semibold text-fg">{monthTitle}</span>
                <button
                  type="button"
                  onClick={() => shiftMonth(1)}
                  aria-label="Next month"
                  className="inline-flex size-7 items-center justify-center rounded-lg border border-line bg-bg-soft text-muted transition-colors hover:bg-surface-2 hover:text-fg"
                >
                  <ChevronRight className="size-4" />
                </button>
              </div>

              {/* Weekday Labels */}
              <div className="mb-1.5 grid grid-cols-7 text-center text-[11px] font-medium text-muted">
                {WEEKDAYS.map((wd) => (
                  <div key={wd} className="py-1">
                    {wd}
                  </div>
                ))}
              </div>

              {/* Calendar Grid */}
              <div
                className="grid grid-cols-7 gap-y-0.5 text-center"
                onMouseLeave={() => setHoveredIso(null)}
              >
                {calendarDays.map((cell) => {
                  const isDisabled = cell.iso > maxIso;
                  const isStart = value?.from === cell.iso;
                  const isEnd = effectiveTo === cell.iso && Boolean(value?.from);
                  const isInRange =
                    Boolean(value?.from) &&
                    Boolean(effectiveTo) &&
                    cell.iso > (value?.from ?? "") &&
                    cell.iso < (effectiveTo ?? "");
                  const isToday = cell.iso === maxIso;

                  return (
                    <button
                      key={cell.iso}
                      type="button"
                      disabled={isDisabled}
                      onMouseEnter={() => setHoveredIso(cell.iso)}
                      onClick={() => handleDayClick(cell.iso)}
                      className={cn(
                        "relative flex h-8 w-full items-center justify-center text-xs tabular-nums transition-colors",
                        !cell.inMonth && "text-muted/40",
                        cell.inMonth && !isStart && !isEnd && "text-fg hover:bg-surface-2",
                        isInRange && "bg-accent/15 text-fg",
                        (isStart || isEnd) &&
                          "rounded-lg bg-accent font-semibold text-accent-ink hover:bg-accent-hover",
                        isStart && !isEnd && "rounded-r-none",
                        isEnd && !isStart && "rounded-l-none",
                        isStart && isEnd && "rounded-lg",
                        isToday && !isStart && !isEnd && "font-semibold text-accent",
                        isDisabled && "cursor-not-allowed opacity-30 hover:bg-transparent"
                      )}
                    >
                      {cell.day}
                    </button>
                  );
                })}
              </div>

              {/* Footer Summary + Clear */}
              <div className="mt-3 flex items-center justify-between border-t border-line pt-2.5 text-[11px]">
                <span className="tabular-nums text-muted">
                  {value?.from
                    ? value.to
                      ? `${formatShortDate(value.from)} – ${formatShortDate(value.to)}`
                      : `From ${formatShortDate(value.from)}`
                    : "Pick start & end date"}
                </span>
                {value?.from ? (
                  <button
                    type="button"
                    onClick={() => {
                      onValueChange(null);
                      setOpen(false);
                    }}
                    className="font-medium text-accent hover:underline"
                  >
                    Clear
                  </button>
                ) : null}
              </div>
            </motion.div>
          ) : null}
        </AnimatePresence>
      </div>
    </div>
  );
}
