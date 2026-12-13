"use client";

// Adapted from beui.dev/components/blocks/morphing-tabs — full-width equal-share (1/N) morphing tabs
import {
  AnimatePresence,
  motion,
  useMotionValue,
  useReducedMotion,
  useSpring,
  useTransform,
  type MotionValue,
} from "motion/react";
import {
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { EASE_OUT, SPRING_GLIDE } from "@/lib/ease";
import { playTabTick } from "@/lib/sound";
import { cn } from "@/lib/utils";

export interface MorphingTabsItem {
  id: string;
  label: string;
  icon?: ReactNode;
  badge?: ReactNode;
  content: ReactNode;
  disabled?: boolean;
}

export interface MorphingTabsProps {
  items: MorphingTabsItem[];
  value?: string;
  defaultValue?: string;
  onValueChange?: (id: string) => void;
  ariaLabel?: string;
  sound?: boolean;
  className?: string;
}

const RAIL_HEIGHT = 48;
const TAB_HEIGHT = 48;
const TAB_RADIUS = 16;
const LIQUID_JOIN = 18;
const PANEL_RADIUS = 18;

function liquidTabPath(
  tabLeft: number,
  surfaceWidth: number,
  tabWidth: number
): string {
  const panelLeft = 0;
  const panelRight = surfaceWidth;
  const left = Math.max(panelLeft, Math.min(panelRight - tabWidth, tabLeft));
  const right = left + tabWidth;
  const top = RAIL_HEIGHT - TAB_HEIGHT;
  const bottom = RAIL_HEIGHT;

  const leftJoin = Math.max(panelLeft, left - LIQUID_JOIN);
  const rightJoin = Math.min(panelRight, right + LIQUID_JOIN);
  const leftDepth = Math.min(LIQUID_JOIN, left - leftJoin);
  const rightDepth = Math.min(LIQUID_JOIN, rightJoin - right);
  const leftControl = leftDepth * 0.55;
  const rightControl = rightDepth * 0.55;
  const leftPanelRadius = Math.min(PANEL_RADIUS, Math.max(0, leftJoin - panelLeft));
  const rightPanelRadius = Math.min(PANEL_RADIUS, Math.max(0, panelRight - rightJoin));

  return [
    `M${panelLeft} ${bottom + PANEL_RADIUS}`,
    `V${bottom + leftPanelRadius}`,
    `Q${panelLeft} ${bottom} ${panelLeft + leftPanelRadius} ${bottom}`,
    `H${leftJoin}`,
    `C${leftJoin + leftControl} ${bottom} ${left} ${bottom - leftDepth + leftControl} ${left} ${bottom - leftDepth}`,
    `V${top + TAB_RADIUS}`,
    `Q${left} ${top} ${left + TAB_RADIUS} ${top}`,
    `H${right - TAB_RADIUS}`,
    `Q${right} ${top} ${right} ${top + TAB_RADIUS}`,
    `V${bottom - rightDepth}`,
    `C${right} ${bottom - rightDepth + rightControl} ${rightJoin - rightControl} ${bottom} ${rightJoin} ${bottom}`,
    `H${panelRight - rightPanelRadius}`,
    `Q${panelRight} ${bottom} ${panelRight} ${bottom + rightPanelRadius}`,
    `V${bottom + PANEL_RADIUS}`,
    "Z",
  ].join(" ");
}

function LiquidMorphSurface({
  left,
  surfaceWidth,
  tabWidth,
}: {
  left: MotionValue<number>;
  surfaceWidth: number;
  tabWidth: number;
}) {
  const d = useTransform(left, (v) =>
    liquidTabPath(v, surfaceWidth, tabWidth)
  );
  return (
    <svg
      aria-hidden="true"
      width={surfaceWidth}
      height={RAIL_HEIGHT + PANEL_RADIUS}
      viewBox={`0 0 ${surfaceWidth} ${RAIL_HEIGHT + PANEL_RADIUS}`}
      className="pointer-events-none absolute left-0 top-0 block overflow-visible"
    >
      <motion.path d={d} className="fill-surface" />
    </svg>
  );
}

export function MorphingTabs({
  items,
  value,
  defaultValue,
  onValueChange,
  ariaLabel = "Workspace sections",
  sound = true,
  className,
}: MorphingTabsProps) {
  const uid = useId();
  const reduce = Boolean(useReducedMotion());
  const railRef = useRef<HTMLDivElement | null>(null);
  const [surfaceWidth, setSurfaceWidth] = useState(0);

  const firstEnabledId =
    items.find((item) => !item.disabled)?.id ?? items[0]?.id ?? "";
  const [internalValue, setInternalValue] = useState(
    defaultValue ?? firstEnabledId
  );
  const controlled = value !== undefined;
  const activeId = controlled ? value : internalValue;

  const activeIndex = useMemo(() => {
    const idx = items.findIndex((i) => i.id === activeId);
    return idx >= 0 ? idx : 0;
  }, [items, activeId]);

  const activeItem = items[activeIndex] ?? items[0];

  useLayoutEffect(() => {
    const el = railRef.current;
    if (!el) return;
    const measure = () => {
      const w = el.getBoundingClientRect().width;
      if (w > 0) setSurfaceWidth(w);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const tabCount = Math.max(1, items.length);
  const tabWidth = surfaceWidth > 0 ? surfaceWidth / tabCount : 0;
  const targetLeft = activeIndex * tabWidth;

  const rawLeft = useMotionValue(targetLeft);
  const smoothLeft = useSpring(rawLeft, SPRING_GLIDE);
  const activeLeft = reduce ? rawLeft : smoothLeft;

  const initializedRef = useRef(false);
  useEffect(() => {
    if (surfaceWidth <= 0) return;
    if (!initializedRef.current || reduce) {
      rawLeft.jump(targetLeft);
      smoothLeft.jump(targetLeft);
      initializedRef.current = true;
    } else {
      rawLeft.set(targetLeft);
    }
  }, [targetLeft, surfaceWidth, reduce, rawLeft, smoothLeft]);

  const handleSelect = (id: string) => {
    if (id === activeId) return;
    if (sound) playTabTick();
    if (!controlled) setInternalValue(id);
    onValueChange?.(id);
  };

  const isFirstTab = activeIndex === 0;
  const isLastTab = activeIndex === tabCount - 1;

  return (
    /* Outer rounded tray wrapping both the tab rail and content panel so middle-tab curves sit cleanly with zero rough edges */
    <div
      className={cn(
        "w-full min-w-0 rounded-[24px] border border-line/80 bg-surface-2 p-2.5 sm:p-3",
        className
      )}
    >
      {/* Full-width Morphing Tab Rail (each tab takes exactly 1/N width) */}
      <div
        ref={railRef}
        className="relative w-full"
        style={{ height: RAIL_HEIGHT }}
      >
        {/* Continuous Liquid Morphing Surface */}
        {surfaceWidth > 0 && tabWidth > 0 ? (
          <LiquidMorphSurface
            left={activeLeft}
            surfaceWidth={surfaceWidth}
            tabWidth={tabWidth}
          />
        ) : null}

        <div
          role="tablist"
          aria-label={ariaLabel}
          className="relative z-10 grid h-full w-full"
          style={{
            gridTemplateColumns: `repeat(${tabCount}, minmax(0, 1fr))`,
          }}
        >
          {items.map((item) => {
            const isActive = item.id === activeItem?.id;
            return (
              <button
                key={item.id}
                id={`${uid}-tab-${item.id}`}
                type="button"
                role="tab"
                disabled={item.disabled}
                aria-selected={isActive}
                aria-controls={`${uid}-panel-${item.id}`}
                onClick={() => handleSelect(item.id)}
                className={cn(
                  "relative flex h-full w-full min-w-0 items-center justify-center gap-1.5 px-2 text-xs font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent/40 sm:gap-2 sm:px-3 sm:text-[13px]",
                  isActive
                    ? "font-semibold text-fg"
                    : "text-muted hover:text-fg",
                  item.disabled && "cursor-not-allowed opacity-45"
                )}
              >
                {item.icon ? (
                  <span
                    className={cn(
                      "shrink-0 transition-colors",
                      isActive ? "text-accent" : "text-muted"
                    )}
                  >
                    {item.icon}
                  </span>
                ) : null}
                <span className="truncate lg:overflow-visible lg:text-clip lg:whitespace-nowrap">{item.label}</span>
                {item.badge !== undefined && item.badge !== null ? (
                  <span
                    className={cn(
                      "shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-medium tabular-nums",
                      isActive
                        ? "bg-accent/15 text-accent"
                        : "bg-surface/80 text-muted"
                    )}
                  >
                    {item.badge}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
      </div>

      {/* Connected Morphing Panel — top corners dynamically match the active tab position so curves stay crisp */}
      <div
        className={cn(
          "relative z-10 rounded-b-[16px] bg-surface p-4 sm:p-5",
          !isFirstTab && "rounded-tl-[18px]",
          !isLastTab && "rounded-tr-[18px]"
        )}
      >
        <AnimatePresence mode="wait" initial={false}>
          {activeItem ? (
            <motion.div
              key={activeItem.id}
              id={`${uid}-panel-${activeItem.id}`}
              role="tabpanel"
              aria-labelledby={`${uid}-tab-${activeItem.id}`}
              initial={reduce ? false : { opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduce ? undefined : { opacity: 0, y: -3 }}
              transition={{ duration: 0.16, ease: EASE_OUT }}
              className="min-w-0"
            >
              {activeItem.content}
            </motion.div>
          ) : null}
        </AnimatePresence>
      </div>
    </div>
  );
}
