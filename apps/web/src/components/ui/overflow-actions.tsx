"use client";

import { MoreHorizontal, X } from "lucide-react";
import {
  AnimatePresence,
  motion,
  useReducedMotion,
  type Transition,
  type Variants,
} from "motion/react";
import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { cn } from "@/lib/utils";

export type OverflowActionsSize = "sm" | "md";

export type OverflowActionItem = {
  /** Unique key for the action. */
  id: string;
  /** Text on the button. A string also becomes the tooltip. */
  label: ReactNode;
  /** Icon shown before the label. Omitted when not set. */
  icon?: ReactNode;
  /** Called when the button is pressed, before the bar's `onAction`. */
  onClick?: () => void;
  /** Dims the button and blocks presses. */
  disabled?: boolean;
  /** Accessible name for the button, for a label that is not plain text. */
  ariaLabel?: string;
  /** Optional custom button classes for this specific item (e.g. danger/warning). */
  className?: string;
};

export type OverflowActionsClassNames = {
  root?: string;
  track?: string;
  action?: string;
  primaryAction?: string;
  overflowAction?: string;
  toggle?: string;
  icon?: string;
  label?: string;
};

export interface OverflowActionsProps {
  /** Actions that always show. */
  primaryActions: OverflowActionItem[];
  /** Extra actions revealed when the toggle expands the bar. */
  overflowActions: OverflowActionItem[];
  /** Controlled expanded state. */
  expanded?: boolean;
  /** Initial expanded state when uncontrolled. Default: false */
  defaultExpanded?: boolean;
  /** Called when expanded state changes. */
  onExpandedChange?: (expanded: boolean) => void;
  /** Called after any action is pressed. */
  onAction?: (item: OverflowActionItem) => void;
  /** Collapse after pressing an action. Default: true */
  collapseOnAction?: boolean;
  /** Button and spacing size. Default: "sm" */
  size?: OverflowActionsSize;
  /**
   * Controls which side the overflow actions expand toward so the bar never
   * stretches past the viewport or container edge. Default: "auto"
   */
  expandDirection?: "auto" | "left" | "right";
  /**
   * When true (default), the expanding pill rail floats above surrounding row
   * content via absolute positioning while preserving the collapsed width in
   * normal flow so table columns and row content never shift.
   */
  floating?: boolean;
  /** Accessible name for the toggle while collapsed. */
  openLabel?: string;
  /** Accessible name for the toggle while expanded. */
  closeLabel?: string;
  /** Classes merged onto the root element. */
  className?: string;
  /** Classes for each internal part. */
  classNames?: OverflowActionsClassNames;
}

const EASE_OUT: [number, number, number, number] = [0.22, 1, 0.36, 1];

const SHELL_TRANSITION: Transition = {
  type: "spring",
  stiffness: 220,
  damping: 17,
  mass: 0.85,
};

const ICON_VARIANTS: Variants = {
  hidden: { opacity: 0, filter: "blur(3px)" },
  visible: {
    opacity: 1,
    filter: "blur(0px)",
    transition: { duration: 0.18, ease: EASE_OUT },
  },
  exit: {
    opacity: 0,
    filter: "blur(3px)",
    transition: { duration: 0.18, ease: EASE_OUT },
  },
};

const OVERFLOW_ACTION_VARIANTS: Variants = {
  hidden: { opacity: 0, filter: "blur(4px)" },
  visible: { opacity: 1, filter: "blur(0px)" },
  exit: { opacity: 0, filter: "blur(4px)" },
};

const TRACK_SIZE_CLASS: Record<OverflowActionsSize, string> = {
  sm: "gap-1 p-1 text-[11px]",
  md: "gap-1.5 p-1.5 text-xs",
};

const GROUP_GAP_CLASS: Record<OverflowActionsSize, string> = {
  sm: "gap-1",
  md: "gap-1.5",
};

const ACTION_SIZE_CLASS: Record<OverflowActionsSize, string> = {
  sm: "h-7 min-w-7 gap-1 px-2.5",
  md: "h-8 min-w-8 gap-1.5 px-3",
};

const TOGGLE_SIZE_CLASS: Record<OverflowActionsSize, string> = {
  sm: "h-7 w-7",
  md: "h-8 w-8",
};

const ICON_SIZE_CLASS: Record<OverflowActionsSize, string> = {
  sm: "h-3 w-3",
  md: "h-3.5 w-3.5",
};

function useControllableExpanded({
  expanded,
  defaultExpanded,
  onExpandedChange,
}: {
  expanded?: boolean;
  defaultExpanded?: boolean;
  onExpandedChange?: (expanded: boolean) => void;
}) {
  const [internalExpanded, setInternalExpanded] = useState(
    defaultExpanded ?? false
  );
  const isControlled = expanded !== undefined;
  const value = expanded ?? internalExpanded;

  const setValue = useCallback(
    (next: boolean) => {
      if (!isControlled) setInternalExpanded(next);
      onExpandedChange?.(next);
    },
    [isControlled, onExpandedChange]
  );

  return [value, setValue] as const;
}

export function OverflowActions({
  primaryActions,
  overflowActions,
  expanded,
  defaultExpanded = false,
  onExpandedChange,
  onAction,
  collapseOnAction = true,
  size = "sm",
  expandDirection = "auto",
  floating = true,
  openLabel = "Show extra actions",
  closeLabel = "Hide extra actions",
  className,
  classNames,
}: OverflowActionsProps) {
  const reduce = useReducedMotion();
  const overflowId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const [resolvedDir, setResolvedDir] = useState<"left" | "right">(
    expandDirection === "right" ? "right" : "left"
  );
  const [isExpanded, setIsExpanded] = useControllableExpanded({
    expanded,
    defaultExpanded,
    onExpandedChange,
  });

  const transition = reduce ? { duration: 0 } : SHELL_TRANSITION;
  const toggleLabel = isExpanded ? closeLabel : openLabel;

  // Position-aware edge check: if expanding right would stretch near/past the
  // viewport or clipping ancestor's right edge, expand leftward instead.
  const measureDirection = useCallback(() => {
    if (expandDirection !== "auto") {
      setResolvedDir(expandDirection);
      return;
    }
    const node = rootRef.current;
    if (!node || typeof window === "undefined") return;
    const rect = node.getBoundingClientRect();
    const estimatedOverflowWidth = Math.max(120, overflowActions.length * 96);

    let rightBound = window.innerWidth - 16;
    let parent = node.parentElement;
    while (parent && parent !== document.body) {
      const style = window.getComputedStyle(parent);
      if (
        style.overflowX === "hidden" ||
        style.overflowX === "auto" ||
        style.overflowX === "scroll" ||
        style.overflowX === "clip"
      ) {
        rightBound = Math.min(rightBound, parent.getBoundingClientRect().right - 8);
        break;
      }
      parent = parent.parentElement;
    }

    const spaceOnRight = rightBound - rect.right;
    setResolvedDir(spaceOnRight >= estimatedOverflowWidth ? "right" : "left");
  }, [expandDirection, overflowActions.length]);

  useLayoutEffect(() => {
    measureDirection();
  }, [measureDirection, isExpanded]);

  useEffect(() => {
    if (!isExpanded) return;
    const onPointerDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setIsExpanded(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsExpanded(false);
    };
    const onResize = () => measureDirection();
    window.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("resize", onResize);
    };
  }, [isExpanded, measureDirection, setIsExpanded]);

  const handleAction = (item: OverflowActionItem) => {
    item.onClick?.();
    onAction?.(item);
    if (collapseOnAction) setIsExpanded(false);
  };

  const overflowGroup = (
    <AnimatePresence mode="popLayout" initial={false}>
      {isExpanded && overflowActions.length > 0 ? (
        <motion.div
          key="overflow-actions"
          id={overflowId}
          layout
          aria-hidden={!isExpanded}
          transition={transition}
          className={cn(
            "relative inline-flex w-max items-center",
            GROUP_GAP_CLASS[size]
          )}
        >
          {overflowActions.map((item) => (
            <ActionButton
              key={item.id}
              item={item}
              size={size}
              reduce={reduce}
              overflow
              visible={isExpanded}
              variants={OVERFLOW_ACTION_VARIANTS}
              onAction={handleAction}
              layoutTransition={transition}
              className={cn(
                classNames?.action,
                classNames?.overflowAction,
                item.className
              )}
              iconClassName={classNames?.icon}
              labelClassName={classNames?.label}
            />
          ))}
        </motion.div>
      ) : null}
    </AnimatePresence>
  );

  const toggleButton =
    overflowActions.length > 0 ? (
      <motion.button
        type="button"
        layout
        aria-expanded={isExpanded}
        aria-controls={isExpanded ? overflowId : undefined}
        aria-label={toggleLabel}
        title={toggleLabel}
        onClick={(e) => {
          e.stopPropagation();
          measureDirection();
          setIsExpanded(!isExpanded);
        }}
        whileTap={reduce ? undefined : { scale: 0.95 }}
        transition={transition}
        className={cn(
          "relative inline-grid shrink-0 place-items-center rounded-full border border-line bg-surface-2 text-fg outline-none transition-colors hover:border-line-strong hover:bg-bg-soft disabled:pointer-events-none disabled:opacity-50",
          "focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-1 focus-visible:ring-offset-surface",
          isExpanded && "border-line-strong bg-bg-soft text-fg",
          TOGGLE_SIZE_CLASS[size],
          classNames?.toggle
        )}
      >
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.span
            key={isExpanded ? "close" : "open"}
            variants={ICON_VARIANTS}
            initial={reduce ? { opacity: 0 } : "hidden"}
            animate={reduce ? { opacity: 1 } : "visible"}
            exit={reduce ? { opacity: 0 } : "exit"}
            className="inline-grid place-items-center"
          >
            {isExpanded ? (
              <X className={ICON_SIZE_CLASS[size]} />
            ) : (
              <MoreHorizontal className={ICON_SIZE_CLASS[size]} />
            )}
          </motion.span>
        </AnimatePresence>
      </motion.button>
    ) : null;

  const trackInner = (
    <motion.div
      layout
      transition={transition}
      className={cn(
        "inline-flex w-max items-center overflow-hidden rounded-full border border-line bg-surface shadow-sm",
        floating &&
          isExpanded &&
          "border-line-strong bg-surface shadow-xl ring-1 ring-line-strong/40",
        TRACK_SIZE_CLASS[size],
        classNames?.track
      )}
    >
      {primaryActions.length > 0 ? (
        <motion.div
          layout
          transition={transition}
          className={cn("inline-flex items-center", GROUP_GAP_CLASS[size])}
        >
          {primaryActions.map((item) => (
            <ActionButton
              key={item.id}
              item={item}
              size={size}
              reduce={reduce}
              onAction={handleAction}
              layoutTransition={transition}
              className={cn(
                classNames?.action,
                classNames?.primaryAction,
                item.className
              )}
              iconClassName={classNames?.icon}
              labelClassName={classNames?.label}
            />
          ))}
        </motion.div>
      ) : null}

      {resolvedDir === "left" ? (
        <>
          {overflowGroup}
          {toggleButton}
        </>
      ) : (
        <>
          {toggleButton}
          {overflowGroup}
        </>
      )}
    </motion.div>
  );

  const track = floating ? (
    <div
      className={cn(
        "absolute top-1/2 -translate-y-1/2",
        resolvedDir === "left" ? "right-0" : "left-0",
        isExpanded ? "z-30" : "z-10"
      )}
    >
      {trackInner}
    </div>
  ) : (
    trackInner
  );

  return (
    <div
      ref={rootRef}
      onClick={(e) => e.stopPropagation()}
      className={cn(
        "relative inline-flex items-center",
        resolvedDir === "left" ? "justify-end" : "justify-start",
        classNames?.root,
        className
      )}
    >
      {/* Fixed-width collapsed spacer keeps table columns and row content completely stationary while the real rail floats over the row */}
      {floating ? (
        <div
          aria-hidden="true"
          className={cn(
            "pointer-events-none invisible inline-flex select-none items-center rounded-full border border-transparent",
            TRACK_SIZE_CLASS[size]
          )}
        >
          {primaryActions.length > 0 ? (
            <div className={cn("inline-flex items-center", GROUP_GAP_CLASS[size])}>
              {primaryActions.map((item) => (
                <span
                  key={item.id}
                  className={cn(
                    "inline-flex shrink-0 items-center justify-center rounded-full border border-transparent font-medium",
                    ACTION_SIZE_CLASS[size],
                    item.className
                  )}
                >
                  {item.icon ? (
                    <span className={cn("inline-flex shrink-0", ICON_SIZE_CLASS[size])}>
                      {item.icon}
                    </span>
                  ) : null}
                  <span className="whitespace-nowrap">{item.label}</span>
                </span>
              ))}
            </div>
          ) : null}
          {overflowActions.length > 0 ? (
            <span
              className={cn(
                "inline-grid shrink-0 place-items-center rounded-full border border-transparent",
                TOGGLE_SIZE_CLASS[size]
              )}
            />
          ) : null}
        </div>
      ) : null}

      {track}
    </div>
  );
}

function ActionButton({
  item,
  size,
  reduce,
  overflow,
  visible = true,
  variants,
  onAction,
  layoutTransition,
  className,
  iconClassName,
  labelClassName,
}: {
  item: OverflowActionItem;
  size: OverflowActionsSize;
  reduce: boolean | null;
  overflow?: boolean;
  visible?: boolean;
  variants?: Variants;
  onAction: (item: OverflowActionItem) => void;
  layoutTransition: Transition;
  className?: string;
  iconClassName?: string;
  labelClassName?: string;
}) {
  const label = typeof item.label === "string" ? item.label : undefined;

  return (
    <motion.span
      layout="position"
      variants={variants}
      initial={variants ? (reduce ? { opacity: 0 } : "hidden") : undefined}
      animate={variants ? (reduce ? { opacity: 1 } : "visible") : undefined}
      exit={variants ? (reduce ? { opacity: 0 } : "exit") : undefined}
      whileTap={reduce || item.disabled ? undefined : { scale: 0.97 }}
      transition={layoutTransition}
      className="inline-flex shrink-0"
    >
      <button
        type="button"
        disabled={item.disabled}
        aria-label={item.ariaLabel}
        tabIndex={overflow && !visible ? -1 : undefined}
        title={label}
        onClick={(e) => {
          e.stopPropagation();
          onAction(item);
        }}
        className={cn(
          "inline-flex shrink-0 items-center justify-center rounded-full border border-line bg-bg-soft font-medium text-fg outline-none transition-colors hover:border-line-strong",
          "disabled:pointer-events-none disabled:opacity-45",
          "focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-1 focus-visible:ring-offset-surface",
          ACTION_SIZE_CLASS[size],
          className
        )}
      >
        {item.icon ? (
          <span
            className={cn(
              "inline-flex shrink-0 items-center justify-center",
              ICON_SIZE_CLASS[size],
              iconClassName
            )}
          >
            {item.icon}
          </span>
        ) : null}
        <span className={cn("whitespace-nowrap", labelClassName)}>
          {item.label}
        </span>
      </button>
    </motion.span>
  );
}
