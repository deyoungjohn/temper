"use client";

import { ChevronLeft, ChevronRight, MoreHorizontal } from "lucide-react";
import * as m from "motion/react-m";
import { useId } from "react";
import { playTabTick } from "@/lib/sound";
import { cn } from "@/lib/utils";

export const MAX_ROWS_PER_PAGE = 10;

interface MotionPaginationProps {
  page: number;
  totalItems: number;
  pageSize?: number;
  onPageChange: (nextPage: number) => void;
  sound?: boolean;
  className?: string;
}

function buildPageRange(current: number, total: number): Array<number | "ellipsis"> {
  if (total <= 7) {
    return Array.from({ length: total }, (_, i) => i + 1);
  }
  const pages: Array<number | "ellipsis"> = [1];
  const start = Math.max(2, current - 1);
  const end = Math.min(total - 1, current + 1);

  if (start > 2) pages.push("ellipsis");
  for (let p = start; p <= end; p++) pages.push(p);
  if (end < total - 1) pages.push("ellipsis");
  pages.push(total);
  return pages;
}

export function MotionPagination({
  page,
  totalItems,
  pageSize = MAX_ROWS_PER_PAGE,
  onPageChange,
  sound = true,
  className,
}: MotionPaginationProps) {
  const layoutGroupId = useId();
  const safeSize = Math.min(Math.max(1, pageSize), MAX_ROWS_PER_PAGE);
  const totalPages = Math.max(1, Math.ceil(totalItems / safeSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const startIdx = totalItems === 0 ? 0 : (safePage - 1) * safeSize + 1;
  const endIdx = Math.min(totalItems, safePage * safeSize);

  const go = (next: number) => {
    const clamped = Math.min(Math.max(1, next), totalPages);
    if (clamped === safePage) return;
    if (sound) playTabTick();
    onPageChange(clamped);
  };

  const range = buildPageRange(safePage, totalPages);

  return (
    <div
      className={cn(
        "flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3 text-xs",
        className
      )}
    >
      <span className="font-mono text-[11px] text-muted tabular-nums">
        Showing {startIdx}–{endIdx} of {totalItems} (max {safeSize}/page)
      </span>

      <nav
        aria-label="Pagination"
        className="inline-flex items-center gap-1 rounded-[10px] border border-line bg-surface-2/60 p-1"
      >
        <button
          type="button"
          onClick={() => go(safePage - 1)}
          disabled={safePage <= 1}
          aria-label="Previous page"
          className="inline-flex h-7 w-7 items-center justify-center rounded-[7px] text-muted transition-colors hover:bg-surface hover:text-fg disabled:cursor-not-allowed disabled:opacity-40"
        >
          <ChevronLeft className="size-3.5" />
        </button>

        {range.map((item, idx) =>
          item === "ellipsis" ? (
            <span
              key={`ellipsis-${idx}`}
              className="inline-flex h-7 w-7 items-center justify-center text-muted"
            >
              <MoreHorizontal className="size-3.5" />
            </span>
          ) : (
            <button
              key={item}
              type="button"
              onClick={() => go(item)}
              aria-current={item === safePage ? "page" : undefined}
              className={cn(
                "relative inline-flex h-7 min-w-7 items-center justify-center rounded-[7px] px-2 font-mono text-xs font-medium tabular-nums transition-colors",
                item === safePage
                  ? "text-accent-ink"
                  : "text-muted hover:text-fg"
              )}
            >
              {item === safePage ? (
                <m.span
                  layoutId={`beui-pagination-pill-${layoutGroupId}`}
                  transition={{ type: "spring", stiffness: 480, damping: 36 }}
                  className="pointer-events-none absolute inset-0 rounded-[7px] bg-accent shadow-[0_2px_8px_rgba(41,98,255,0.35)]"
                />
              ) : null}
              <span className="relative z-10">{item}</span>
            </button>
          )
        )}

        <button
          type="button"
          onClick={() => go(safePage + 1)}
          disabled={safePage >= totalPages}
          aria-label="Next page"
          className="inline-flex h-7 w-7 items-center justify-center rounded-[7px] text-muted transition-colors hover:bg-surface hover:text-fg disabled:cursor-not-allowed disabled:opacity-40"
        >
          <ChevronRight className="size-3.5" />
        </button>
      </nav>
    </div>
  );
}
