"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, type PanInfo } from "motion/react";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronUp,
  Info,
  X,
  XCircle,
} from "lucide-react";
import { cn } from "@/lib/utils";

export type ToastTone = "success" | "error" | "warning" | "info";

export interface ToastItem {
  id: string;
  title: string;
  description?: string;
  tone: ToastTone;
  durationMs: number;
  createdAt: number;
}

export interface ToastInput {
  title: string;
  description?: string;
  tone?: ToastTone;
  durationMs?: number;
}

interface ToastContextValue {
  push: (input: ToastInput) => string;
  success: (title: string, description?: string, durationMs?: number) => string;
  error: (title: string, description?: string, durationMs?: number) => string;
  warning: (title: string, description?: string, durationMs?: number) => string;
  info: (title: string, description?: string, durationMs?: number) => string;
  dismiss: (id: string) => void;
  clear: () => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

const ISLAND_SPRING = {
  type: "spring" as const,
  duration: 0.45,
  bounce: 0.08,
};

const MAX_VISIBLE_TOASTS = 5;

function toneStyles(tone: ToastTone) {
  switch (tone) {
    case "success":
      return {
        icon: CheckCircle2,
        iconClass: "text-success",
        badgeClass: "bg-success-bg text-success border-success/30",
        ringClass: "border-success/35",
      };
    case "error":
      return {
        icon: XCircle,
        iconClass: "text-danger",
        badgeClass: "bg-danger-bg text-danger border-danger/30",
        ringClass: "border-danger/35",
      };
    case "warning":
      return {
        icon: AlertTriangle,
        iconClass: "text-warn",
        badgeClass: "bg-warn-bg text-warn border-warn/30",
        ringClass: "border-warn/35",
      };
    default:
      return {
        icon: Info,
        iconClass: "text-accent",
        badgeClass: "bg-accent/15 text-accent border-accent/30",
        ringClass: "border-accent/35",
      };
  }
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [expanded, setExpanded] = useState(false);
  const [paused, setPaused] = useState(false);
  const [mounted, setMounted] = useState(false);
  const timersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());

  useEffect(() => {
    setMounted(true);
    return () => {
      for (const timer of timersRef.current.values()) {
        clearTimeout(timer);
      }
      timersRef.current.clear();
    };
  }, []);

  const dismiss = useCallback((id: string) => {
    const existing = timersRef.current.get(id);
    if (existing) {
      clearTimeout(existing);
      timersRef.current.delete(id);
    }
    setToasts((prev) => {
      const next = prev.filter((item) => item.id !== id);
      if (next.length <= 1) setExpanded(false);
      return next;
    });
  }, []);

  const clear = useCallback(() => {
    for (const timer of timersRef.current.values()) {
      clearTimeout(timer);
    }
    timersRef.current.clear();
    setToasts([]);
    setExpanded(false);
  }, []);

  const push = useCallback((input: ToastInput): string => {
    const id = `toast_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const nextItem: ToastItem = {
      id,
      title: input.title,
      description: input.description,
      tone: input.tone ?? "info",
      durationMs: input.durationMs ?? (input.tone === "error" ? 6500 : 4800),
      createdAt: Date.now(),
    };
    setToasts((prev) => [nextItem, ...prev].slice(0, MAX_VISIBLE_TOASTS));
    return id;
  }, []);

  // Manage auto-dismiss timers; pause while user hovers or expands stack
  useEffect(() => {
    if (paused) {
      for (const timer of timersRef.current.values()) {
        clearTimeout(timer);
      }
      timersRef.current.clear();
      return;
    }

    for (const item of toasts) {
      if (item.durationMs <= 0) continue;
      if (timersRef.current.has(item.id)) continue;
      const timer = setTimeout(() => {
        dismiss(item.id);
      }, item.durationMs);
      timersRef.current.set(item.id, timer);
    }

    return () => {
      const activeIds = new Set(toasts.map((t) => t.id));
      for (const [id, timer] of timersRef.current.entries()) {
        if (!activeIds.has(id)) {
          clearTimeout(timer);
          timersRef.current.delete(id);
        }
      }
    };
  }, [toasts, paused, dismiss]);

  const value = useMemo<ToastContextValue>(
    () => ({
      push,
      success: (title, description, durationMs) =>
        push({ title, description, tone: "success", durationMs }),
      error: (title, description, durationMs) =>
        push({ title, description, tone: "error", durationMs }),
      warning: (title, description, durationMs) =>
        push({ title, description, tone: "warning", durationMs }),
      info: (title, description, durationMs) =>
        push({ title, description, tone: "info", durationMs }),
      dismiss,
      clear,
    }),
    [push, dismiss, clear]
  );

  const handleDragEnd = (id: string, _e: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    if (Math.abs(info.offset.x) > 80 || Math.abs(info.velocity.x) > 350) {
      dismiss(id);
    }
  };

  const stackContent = (
    <div
      aria-live="polite"
      aria-label="Notifications"
      className="pointer-events-none fixed bottom-4 right-4 z-[200] flex w-[22rem] max-w-[calc(100vw-2rem)] flex-col items-end gap-2"
      onMouseEnter={() => {
        setPaused(true);
        if (toasts.length > 1) setExpanded(true);
      }}
      onMouseLeave={() => {
        setPaused(false);
        setExpanded(false);
      }}
    >
      <AnimatePresence mode="popLayout" initial={false}>
        {toasts.length > 0 ? (
          <motion.div
            key="temper-toast-island"
            layout
            initial={{ opacity: 0, y: 18, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 14, scale: 0.94 }}
            transition={ISLAND_SPRING}
            className="pointer-events-auto flex w-full flex-col gap-2"
          >
            {expanded && toasts.length > 1 ? (
              <div className="flex items-center justify-between px-1 text-[11px] text-muted">
                <span className="font-medium tabular-nums">
                  {toasts.length} notifications
                </span>
                <button
                  type="button"
                  onClick={clear}
                  className="rounded px-1.5 py-0.5 text-[11px] font-medium text-muted transition-colors hover:bg-surface-2 hover:text-fg"
                >
                  Clear all
                </button>
              </div>
            ) : null}

            <div className="relative flex w-full flex-col gap-2">
              <AnimatePresence mode="popLayout" initial={false}>
                {(expanded ? toasts : toasts.slice(0, 1)).map((item, idx) => {
                  const meta = toneStyles(item.tone);
                  const Icon = meta.icon;
                  const hiddenCount = !expanded && idx === 0 ? toasts.length - 1 : 0;
                  return (
                    <motion.div
                      key={item.id}
                      layout
                      role="status"
                      drag="x"
                      dragConstraints={{ left: 0, right: 0 }}
                      dragElastic={0.45}
                      onDragEnd={(e, info) => handleDragEnd(item.id, e, info)}
                      initial={{ opacity: 0, y: 12, scale: 0.96 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, x: 48, scale: 0.94 }}
                      transition={ISLAND_SPRING}
                      className={cn(
                        "group relative w-full cursor-grab rounded-[18px] border bg-surface/95 px-3.5 py-3 shadow-2xl backdrop-blur-md active:cursor-grabbing",
                        meta.ringClass
                      )}
                    >
                      <div className="flex items-start gap-2.5">
                        <span className="mt-0.5 shrink-0">
                          <Icon className={cn("size-4", meta.iconClass)} aria-hidden="true" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-medium leading-snug text-fg break-words">
                            {item.title}
                          </p>
                          {item.description ? (
                            <p className="mt-0.5 text-[11px] leading-relaxed text-muted break-words">
                              {item.description}
                            </p>
                          ) : null}
                          {hiddenCount > 0 ? (
                            <button
                              type="button"
                              onClick={() => setExpanded(true)}
                              className="mt-1.5 inline-flex items-center gap-1 rounded-full border border-line bg-bg-soft px-2 py-0.5 text-[10px] font-medium text-muted transition-colors hover:text-fg"
                            >
                              <ChevronUp className="size-3" />
                              +{hiddenCount} more
                            </button>
                          ) : null}
                        </div>
                        <button
                          type="button"
                          onClick={() => dismiss(item.id)}
                          aria-label="Dismiss notification"
                          className="shrink-0 rounded-full p-1 text-muted transition-colors hover:bg-surface-2 hover:text-fg"
                        >
                          <X className="size-3.5" />
                        </button>
                      </div>
                    </motion.div>
                  );
                })}
              </AnimatePresence>
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );

  return (
    <ToastContext.Provider value={value}>
      {children}
      {mounted && typeof document !== "undefined"
        ? createPortal(stackContent, document.body)
        : null}
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error("useToast must be used within a ToastProvider.");
  }
  return ctx;
}
