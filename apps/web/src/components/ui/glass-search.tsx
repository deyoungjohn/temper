"use client";

import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
} from "react";
import { AnimatePresence, motion } from "motion/react";
import { Loader2, Search, X } from "lucide-react";
import { cn } from "@/lib/utils";

export interface GlassSearchItem {
  value: string;
  label: string;
  description?: string;
  badge?: string;
  icon?: ReactNode;
  keywords?: string[];
  disabled?: boolean;
}

export interface GlassSearchLayer {
  value: string;
  label: string;
  icon?: ReactNode;
  items?: GlassSearchItem[];
  search?: (query: string, signal: AbortSignal) => Promise<GlassSearchItem[]>;
}

export interface GlassSearchProps {
  layers: GlassSearchLayer[];
  label: string;
  placeholder?: string;
  onAction: (item: GlassSearchItem, layer: GlassSearchLayer) => unknown;
  onSubmitRaw?: (query: string) => unknown;
  onQueryChange?: (query: string) => void;
  defaultLayer?: string | null;
  onLayerChange?: (layer: string | null) => void;
  layersAfter?: number;
  tempo?: "default" | "quick";
  empty?: ReactNode;
  limit?: number;
  compact?: boolean;
  className?: string;
  inputRef?: React.Ref<HTMLInputElement>;
}

interface RankedEntry {
  item: GlassSearchItem;
  layer: GlassSearchLayer;
  score: number;
}

function rankStaticItems(
  items: GlassSearchItem[],
  query: string
): Array<{ item: GlassSearchItem; score: number }> {
  const q = query.trim().toLowerCase();
  if (!q) return items.map((item, idx) => ({ item, score: 100 - idx * 0.01 }));

  const out: Array<{ item: GlassSearchItem; score: number }> = [];
  for (const item of items) {
    const label = item.label.toLowerCase();
    const desc = (item.description ?? "").toLowerCase();
    const kws = (item.keywords ?? []).map((k) => k.toLowerCase());

    if (label.startsWith(q)) {
      out.push({ item, score: 400 });
    } else if (label.split(/[\s/\-_]+/).some((w) => w.startsWith(q))) {
      out.push({ item, score: 300 });
    } else if (label.includes(q)) {
      out.push({ item, score: 200 });
    } else if (desc.includes(q) || kws.some((k) => k.includes(q))) {
      out.push({ item, score: 100 });
    }
  }
  return out.sort((a, b) => b.score - a.score);
}

export function GlassSearch({
  layers,
  label,
  placeholder = "Search…",
  onAction,
  onSubmitRaw,
  onQueryChange,
  defaultLayer = null,
  onLayerChange,
  layersAfter = 450,
  tempo = "quick",
  empty = "No results",
  limit = 20,
  compact = false,
  className,
  inputRef,
}: GlassSearchProps) {
  const listboxId = useId();
  const rootRef = useRef<HTMLDivElement | null>(null);
  const innerInputRef = useRef<HTMLInputElement | null>(null);

  const [query, setQuery] = useState("");
  const [activeLayerId, setActiveLayerId] = useState<string | null>(defaultLayer);
  const [focused, setFocused] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [showDroplets, setShowDroplets] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [asyncResults, setAsyncResults] = useState<Record<string, GlassSearchItem[]>>({});
  const [loadingLayers, setLoadingLayers] = useState<Record<string, boolean>>({});
  const [rimPos, setRimPos] = useState({ x: 50, y: 50 });

  const openDuration = tempo === "quick" ? 0.25 : 0.36;
  const closeDuration = tempo === "quick" ? 0.2 : 0.3;

  const setLayer = useCallback(
    (next: string | null) => {
      setActiveLayerId(next);
      onLayerChange?.(next);
      setActiveIndex(0);
    },
    [onLayerChange]
  );

  // Budding droplets when empty & focused or hovered
  useEffect(() => {
    if (query.trim().length > 0 || activeLayerId !== null || layers.length <= 1) {
      setShowDroplets(false);
      return;
    }
    if (!focused && !hovered) {
      setShowDroplets(false);
      return;
    }
    const timer = window.setTimeout(() => setShowDroplets(true), layersAfter);
    return () => window.clearTimeout(timer);
  }, [focused, hovered, query, activeLayerId, layers.length, layersAfter]);

  // Close panel on outside click
  useEffect(() => {
    const onPointerDown = (e: globalThis.MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setFocused(false);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, []);

  // Run async layer search functions with AbortController
  useEffect(() => {
    const q = query.trim();
    if (!q) {
      setAsyncResults({});
      setLoadingLayers({});
      return;
    }

    const controllers: AbortController[] = [];
    const targetLayers = layers.filter(
      (l) => l.search && (activeLayerId === null || activeLayerId === l.value)
    );

    const timer = window.setTimeout(() => {
      for (const layer of targetLayers) {
        const controller = new AbortController();
        controllers.push(controller);
        setLoadingLayers((prev) => ({ ...prev, [layer.value]: true }));

        layer
          .search!(q, controller.signal)
          .then((items) => {
            if (controller.signal.aborted) return;
            setAsyncResults((prev) => ({ ...prev, [layer.value]: items }));
          })
          .catch(() => {
            if (controller.signal.aborted) return;
            setAsyncResults((prev) => ({ ...prev, [layer.value]: [] }));
          })
          .finally(() => {
            if (controller.signal.aborted) return;
            setLoadingLayers((prev) => ({ ...prev, [layer.value]: false }));
          });
      }
    }, 160);

    return () => {
      window.clearTimeout(timer);
      for (const c of controllers) c.abort();
    };
  }, [query, activeLayerId, layers]);

  const entries: RankedEntry[] = useMemo(() => {
    const q = query.trim();
    const out: RankedEntry[] = [];
    for (const layer of layers) {
      if (activeLayerId !== null && layer.value !== activeLayerId) continue;
      if (layer.items) {
        for (const { item, score } of rankStaticItems(layer.items, q)) {
          out.push({ item, layer, score });
        }
      }
      if (layer.search && q) {
        const liveItems = asyncResults[layer.value] ?? [];
        liveItems.forEach((item, idx) => {
          out.push({ item, layer, score: 250 - idx });
        });
      }
    }
    return out.slice(0, limit);
  }, [layers, activeLayerId, query, asyncResults, limit]);

  const isLoading = Object.values(loadingLayers).some(Boolean);
  const hasQuery = query.trim().length > 0;
  const resultsOpen = focused && (hasQuery || activeLayerId !== null);
  const activeLayerObj = layers.find((l) => l.value === activeLayerId) ?? null;

  useEffect(() => {
    setActiveIndex(0);
  }, [query, activeLayerId, entries.length]);

  const selectEntry = async (entry: RankedEntry) => {
    if (entry.item.disabled) return;
    await onAction(entry.item, entry.layer);
    setQuery("");
    onQueryChange?.("");
    setFocused(false);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((prev) => (entries.length > 0 ? (prev + 1) % entries.length : 0));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((prev) =>
        entries.length > 0 ? (prev - 1 + entries.length) % entries.length : 0
      );
    } else if (e.key === "Enter") {
      e.preventDefault();
      const chosen = entries[activeIndex];
      if (chosen) {
        void selectEntry(chosen);
      } else if (hasQuery && onSubmitRaw) {
        void onSubmitRaw(query.trim());
        setQuery("");
        onQueryChange?.("");
        setFocused(false);
      }
    } else if (e.key === "Escape") {
      e.preventDefault();
      if (query) {
        setQuery("");
        onQueryChange?.("");
      } else if (activeLayerId) {
        setLayer(null);
      } else {
        setFocused(false);
        innerInputRef.current?.blur();
      }
    } else if (e.key === "Backspace" && !query && activeLayerId) {
      e.preventDefault();
      setLayer(null);
    }
  };

  const handlePointerMove = (e: MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 100;
    const y = ((e.clientY - rect.top) / Math.max(1, rect.height)) * 100;
    setRimPos({ x, y });
  };

  return (
    <div
      ref={rootRef}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      className={cn("relative z-30", className)}
    >
      <div className="flex items-center gap-1.5">
        {/* Single Liquid Glass Body */}
        <div
          onMouseMove={handlePointerMove}
          style={{
            backgroundImage: `radial-gradient(120px circle at ${rimPos.x}% ${rimPos.y}%, rgba(255,255,255,0.14), transparent 65%)`,
          }}
          className={cn(
            "relative flex min-w-0 flex-1 items-center gap-2 rounded-[22px] border border-black/25 bg-surface/75 px-3 shadow-[0_8px_28px_-10px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.14)] backdrop-blur-md backdrop-saturate-150 transition-colors dark:border-white/15 dark:bg-[#1e222d]/80",
            compact ? "h-10" : "h-11"
          )}
        >
          {isLoading ? (
            <Loader2 className="size-4 shrink-0 animate-spin text-accent" />
          ) : (
            <Search
              className={cn(
                "size-4 shrink-0 transition-colors",
                focused || hasQuery ? "text-fg" : "text-muted"
              )}
            />
          )}

          {activeLayerObj && (
            <button
              type="button"
              onClick={() => setLayer(null)}
              title={`Clear ${activeLayerObj.label} filter`}
              className="inline-flex shrink-0 items-center gap-1 rounded-full border border-white/15 bg-accent/15 px-2 py-0.5 text-[11px] font-medium text-accent transition hover:bg-accent/25"
            >
              {activeLayerObj.icon}
              <span>{activeLayerObj.label}</span>
              <X className="size-2.5" />
            </button>
          )}

          <input
            ref={(node) => {
              innerInputRef.current = node;
              if (typeof inputRef === "function") {
                inputRef(node);
              } else if (inputRef && typeof inputRef === "object") {
                (inputRef as React.MutableRefObject<HTMLInputElement | null>).current = node;
              }
            }}
            type="text"
            role="combobox"
            aria-label={label}
            aria-expanded={resultsOpen}
            aria-controls={listboxId}
            aria-autocomplete="list"
            value={query}
            onFocus={() => setFocused(true)}
            onChange={(e) => {
              const next = e.target.value;
              setQuery(next);
              onQueryChange?.(next);
            }}
            onKeyDown={handleKeyDown}
            placeholder={placeholder}
            className="min-w-0 flex-1 bg-transparent text-xs text-fg placeholder:text-muted/80 focus:outline-none"
          />

          {hasQuery && (
            <button
              type="button"
              onClick={() => {
                setQuery("");
                onQueryChange?.("");
                innerInputRef.current?.focus();
              }}
              aria-label="Clear search"
              className="grid size-5 shrink-0 place-items-center rounded-full bg-white/10 text-muted transition hover:bg-white/20 hover:text-fg"
            >
              <X className="size-3" />
            </button>
          )}
        </div>

        {/* Budding Liquid Glass Layer Droplets */}
        <AnimatePresence>
          {showDroplets && (
            <motion.div
              initial={{ opacity: 0, width: 0 }}
              animate={{ opacity: 1, width: "auto" }}
              exit={{ opacity: 0, width: 0 }}
              transition={{ duration: openDuration, ease: [0.22, 1, 0.36, 1] }}
              className="flex shrink-0 items-center gap-1 overflow-hidden"
            >
              {layers.slice(0, 3).map((layer, idx) => (
                <motion.button
                  key={layer.value}
                  type="button"
                  title={layer.label}
                  aria-label={layer.label}
                  initial={{ scale: 0.65, opacity: 0, filter: "blur(4px)" }}
                  animate={{ scale: 1, opacity: 1, filter: "blur(0px)" }}
                  exit={{ scale: 0.65, opacity: 0, filter: "blur(4px)" }}
                  transition={{
                    duration: openDuration,
                    delay: idx * 0.04,
                    ease: [0.22, 1, 0.36, 1],
                  }}
                  onClick={() => {
                    setLayer(layer.value);
                    setFocused(true);
                    innerInputRef.current?.focus();
                  }}
                  className={cn(
                    "grid shrink-0 place-items-center rounded-full border border-black/20 bg-surface/80 text-muted shadow-[0_6px_18px_-6px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.16)] backdrop-blur-md transition hover:scale-105 hover:text-fg dark:border-white/15 dark:bg-[#1e222d]/85",
                    compact ? "size-8" : "size-9"
                  )}
                >
                  {layer.icon ?? <span className="text-[10px] font-semibold">{layer.label[0]}</span>}
                </motion.button>
              ))}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Expanding Frosted Glass Results Sheet */}
      <AnimatePresence>
        {resultsOpen && (
          <motion.div
            id={listboxId}
            role="listbox"
            initial={{ opacity: 0, y: -4, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, scale: 0.985 }}
            transition={{
              duration: resultsOpen ? openDuration : closeDuration,
              ease: [0.22, 1, 0.36, 1],
            }}
            className="absolute left-0 right-0 top-full z-50 mt-1.5 overflow-hidden rounded-[20px] border border-black/25 bg-surface/92 p-1.5 shadow-[0_18px_42px_-12px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.12)] backdrop-blur-xl backdrop-saturate-150 dark:border-white/15 dark:bg-[#171b26]/95"
          >
            {/* Layer Filter Chips */}
            {layers.length > 1 && (
              <div className="mb-1 flex flex-wrap items-center gap-1 border-b border-line/60 px-1.5 pb-1.5">
                <button
                  type="button"
                  onClick={() => setLayer(null)}
                  className={cn(
                    "rounded-full px-2 py-0.5 text-[10px] font-medium transition",
                    activeLayerId === null
                      ? "bg-accent text-accent-ink"
                      : "bg-surface-2/70 text-muted hover:text-fg"
                  )}
                >
                  All
                </button>
                {layers.map((layer) => (
                  <button
                    key={layer.value}
                    type="button"
                    onClick={() => setLayer(activeLayerId === layer.value ? null : layer.value)}
                    className={cn(
                      "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium transition",
                      activeLayerId === layer.value
                        ? "bg-accent text-accent-ink"
                        : "bg-surface-2/70 text-muted hover:text-fg"
                    )}
                  >
                    {layer.icon}
                    <span>{layer.label}</span>
                  </button>
                ))}
              </div>
            )}

            <div className="max-h-64 overflow-y-auto overscroll-contain">
              {entries.length === 0 ? (
                <div className="px-3 py-2.5 text-xs text-muted">
                  {isLoading ? "Searching Solana onchain pools…" : empty}
                </div>
              ) : (
                entries.map((entry, idx) => {
                  const isActive = idx === activeIndex;
                  return (
                    <button
                      key={`${entry.layer.value}:${entry.item.value}`}
                      type="button"
                      role="option"
                      aria-selected={isActive}
                      onMouseEnter={() => setActiveIndex(idx)}
                      onClick={() => void selectEntry(entry)}
                      className={cn(
                        "flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-xs transition-colors",
                        isActive ? "bg-accent/15 text-fg" : "text-fg hover:bg-surface-2/80"
                      )}
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        {entry.item.icon ?? entry.layer.icon}
                        <div className="min-w-0">
                          <div className="truncate font-medium text-fg">{entry.item.label}</div>
                          {entry.item.description && (
                            <div className="truncate font-mono text-[10px] text-muted">
                              {entry.item.description}
                            </div>
                          )}
                        </div>
                      </div>
                      {entry.item.badge && (
                        <span className="shrink-0 rounded-full border border-line/80 bg-surface-2/80 px-2 py-0.5 font-mono text-[10px] text-muted tabular-nums">
                          {entry.item.badge}
                        </span>
                      )}
                    </button>
                  );
                })
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
