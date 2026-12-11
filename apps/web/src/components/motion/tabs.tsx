"use client";

// Adapted from beui.dev/components/motion/tabs
import { motion, MotionConfig, useReducedMotion, type Transition } from "motion/react";
import {
  createContext,
  useCallback,
  useContext,
  useId,
  useMemo,
  useState,
  type ButtonHTMLAttributes,
  type HTMLAttributes,
  type ReactNode,
} from "react";
import { EASE_OUT } from "@/components/ui/motion";
import { playSelectTick } from "@/lib/sound";
import { cn } from "@/lib/utils";

type Variant = "pill" | "underline" | "segment";

type TabsCtxValue = {
  value: string;
  setValue: (v: string) => void;
  layoutId: string;
  variant: Variant;
};

const TabsCtx = createContext<TabsCtxValue | null>(null);

function useTabs() {
  const ctx = useContext(TabsCtx);
  if (!ctx) throw new Error("Tabs.* must be used inside <Tabs>");
  return ctx;
}

const SPRING_TRANSITION: Transition = {
  type: "spring",
  stiffness: 260,
  damping: 34,
  mass: 1.05,
};

export function Tabs<T extends string = string>({
  defaultValue,
  value,
  onValueChange,
  variant = "pill",
  sound = true,
  children,
  className,
}: {
  defaultValue?: T;
  value?: T;
  onValueChange?: (v: T) => void;
  variant?: Variant;
  sound?: boolean;
  children: ReactNode;
  className?: string;
}) {
  const [internal, setInternal] = useState<string>(defaultValue ?? "");
  const layoutId = useId();
  const reduce = useReducedMotion();
  const controlled = value !== undefined;
  const current = controlled ? value : internal;

  const setValue = useCallback(
    (v: string) => {
      if (v !== current) {
        playSelectTick(sound);
      }
      if (!controlled) setInternal(v);
      onValueChange?.(v as T);
    },
    [controlled, current, onValueChange, sound]
  );

  const ctx = useMemo(
    () => ({ value: current, setValue, layoutId, variant }),
    [current, setValue, layoutId, variant]
  );

  return (
    <MotionConfig transition={reduce ? { duration: 0 } : SPRING_TRANSITION}>
      <TabsCtx.Provider value={ctx}>
        <motion.div layoutRoot className={className}>
          {children}
        </motion.div>
      </TabsCtx.Provider>
    </MotionConfig>
  );
}

const LIST_CLASSES: Record<Variant, string> = {
  pill: "inline-flex items-center gap-1 rounded-full border border-line bg-surface-2 p-1 shadow-sm",
  segment: "inline-flex items-center gap-0.5 rounded-full border border-line bg-surface-2 p-0.5",
  underline: "inline-flex items-center gap-1 border-b border-line",
};

export function TabsList({
  children,
  className,
  ...props
}: HTMLAttributes<HTMLDivElement>) {
  const { variant } = useTabs();
  return (
    <div
      role="tablist"
      className={cn(LIST_CLASSES[variant], "max-w-full overflow-x-auto [scrollbar-width:none]", className)}
      {...props}
    >
      {children}
    </div>
  );
}

export function TabsTrigger({
  value,
  icon,
  children,
  className,
  indicatorClassName,
  onClick,
  ...props
}: {
  value: string;
  icon?: ReactNode;
  indicatorClassName?: string;
} & Omit<ButtonHTMLAttributes<HTMLButtonElement>, "value">) {
  const { value: current, setValue, layoutId, variant } = useTabs();
  const active = current === value;

  if (variant === "underline") {
    return (
      <button
        type="button"
        role="tab"
        aria-selected={active}
        onClick={(e) => {
          onClick?.(e);
          if (!e.defaultPrevented) setValue(value);
        }}
        className={cn(
          "relative inline-flex min-h-[40px] shrink-0 items-center gap-1.5 whitespace-nowrap px-3 pb-2 pt-1 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fg/30",
          active ? "text-fg" : "text-muted hover:text-fg",
          className
        )}
        {...props}
      >
        {icon ? <span className="inline-flex shrink-0">{icon}</span> : null}
        {children}
        {active ? (
          <motion.span
            layoutId={layoutId}
            className={cn("absolute bottom-0 left-0 right-0 h-[2px] bg-accent", indicatorClassName)}
          />
        ) : null}
      </button>
    );
  }

  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      onClick={(e) => {
        onClick?.(e);
        if (!e.defaultPrevented) setValue(value);
      }}
      className={cn(
        "relative inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fg/30",
        active ? "text-accent-ink" : "text-muted hover:text-fg",
        className
      )}
      {...props}
    >
      {active ? (
        <motion.span
          layoutId={layoutId}
          className={cn(
            "absolute inset-0 rounded-full bg-accent shadow-sm",
            indicatorClassName
          )}
        />
      ) : null}
      <span className="relative z-10 inline-flex items-center gap-1.5">
        {icon ? <span className="inline-flex shrink-0">{icon}</span> : null}
        {children}
      </span>
    </button>
  );
}

export function TabsContent({
  value,
  children,
  className,
}: {
  value: string;
  children: ReactNode;
  className?: string;
}) {
  const { value: current } = useTabs();
  const reduce = useReducedMotion();
  if (current !== value) return null;

  return (
    <motion.div
      role="tabpanel"
      key={value}
      initial={reduce ? false : { opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18, ease: EASE_OUT }}
      className={cn("mt-4 outline-none", className)}
    >
      {children}
    </motion.div>
  );
}
