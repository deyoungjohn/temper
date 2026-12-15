"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocalStorageState } from "@/lib/use-local-state";
import { useTheme } from "next-themes";
import { FastForward, Pause, Play, RotateCcw } from "lucide-react";
import {
  CandlestickSeries,
  ColorType,
  HistogramSeries,
  LineSeries,
  LineStyle,
  createChart,
  createSeriesMarkers,
  type IChartApi,
  type ISeriesApi,
  type ISeriesMarkersPluginApi,
  type SeriesMarker,
  type Time,
  type UTCTimestamp,
} from "lightweight-charts";
import type { OhlcvBar, BasisSnapshot } from "@temper/core";
import type { PineSeriesOutput, PineTradeOutput } from "@temper/core/pine";
import { playTabTick } from "@/lib/sound";

interface TemperChartProps {
  ticker: string;
  pairLabel: string;
  bars: OhlcvBar[];
  series: PineSeriesOutput[];
  trades: PineTradeOutput[];
  basis: BasisSnapshot | null;
  /** Incrementing this counter starts a TradingView-style bar-by-bar replay animation. */
  replayTrigger?: number;
  /** Emits the active bar timestamp during bar-by-bar replay so summary KPIs update live. */
  onReplayProgress?: (state: { active: boolean; currentTimestampSec: number | null }) => void;
}

type ReplaySpeed = 1 | 2 | 5 | 10;

const REPLAY_SPEEDS: ReplaySpeed[] = [1, 2, 5, 10];
const REPLAY_STEP_CONFIG: Record<ReplaySpeed, { intervalMs: number; stepBars: number }> = {
  1: { intervalMs: 110, stepBars: 1 },
  2: { intervalMs: 50, stepBars: 1 },
  5: { intervalMs: 32, stepBars: 2 },
  10: { intervalMs: 24, stepBars: 5 },
};

const INDICATOR_PALETTE = ["#2962ff", "#fb8c00", "#7b61ff", "#089981"];

function toUtcTime(sec: number): UTCTimestamp {
  return sec as UTCTimestamp;
}

function formatReplayTimestamp(sec: number): string {
  const d = new Date(sec * 1000);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "UTC",
  });
}

function computePriceFormat(bars: OhlcvBar[]): { type: "price"; precision: number; minMove: number } {
  const closes = bars
    .map((b) => b.close)
    .filter((v) => Number.isFinite(v) && v > 0)
    .sort((a, b) => a - b);
  const med = closes[Math.floor(closes.length / 2)] ?? 100;
  if (med < 0.00001) return { type: "price", precision: 9, minMove: 0.000000001 };
  if (med < 0.0001) return { type: "price", precision: 8, minMove: 0.00000001 };
  if (med < 0.001) return { type: "price", precision: 7, minMove: 0.0000001 };
  if (med < 0.01) return { type: "price", precision: 6, minMove: 0.000001 };
  if (med < 0.1) return { type: "price", precision: 5, minMove: 0.00001 };
  if (med < 1) return { type: "price", precision: 4, minMove: 0.0001 };
  return { type: "price", precision: 2, minMove: 0.01 };
}

function buildTradeMarkers(
  trades: PineTradeOutput[],
  maxTimestampSec?: number
): SeriesMarker<Time>[] {
  if (trades.length === 0) return [];
  const markers: SeriesMarker<Time>[] = [];
  const slice = maxTimestampSec === undefined ? trades.slice(-40) : trades;
  for (const t of slice) {
    if (maxTimestampSec === undefined || t.entryTime <= maxTimestampSec) {
      markers.push({
        time: toUtcTime(t.entryTime),
        position: "belowBar",
        color: "#089981",
        shape: "arrowUp",
        size: 0.8,
      });
    }
    if (maxTimestampSec === undefined || t.exitTime <= maxTimestampSec) {
      markers.push({
        time: toUtcTime(t.exitTime),
        position: "aboveBar",
        color: t.pnl >= 0 ? "#2962ff" : "#f23645",
        shape: "arrowDown",
        size: 0.8,
      });
    }
  }
  markers.sort((a, b) => Number(a.time) - Number(b.time));
  return markers;
}

function IndicatorSwitch({
  label,
  checked,
  color,
  onToggle,
}: {
  label: string;
  checked: boolean;
  color: string;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => {
        playTabTick();
        onToggle();
      }}
      className={`inline-flex min-h-6 items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-medium transition-colors ${
        checked
          ? "border-line bg-surface-2 text-fg"
          : "border-line bg-bg-soft/70 text-muted hover:text-fg"
      }`}
    >
      <span
        className="h-2 w-2 rounded-full transition-opacity"
        style={{ backgroundColor: color, opacity: checked ? 1 : 0.35 }}
      />
      <span>{label}</span>
      <span
        className={`relative inline-flex h-3.5 w-6 items-center rounded-full transition-colors ${
          checked ? "bg-accent" : "bg-line"
        }`}
      >
        <span
          className={`inline-block h-2.5 w-2.5 rounded-full bg-white shadow-sm transition-transform ${
            checked ? "translate-x-3" : "translate-x-0.5"
          }`}
        />
      </span>
    </button>
  );
}

export function TemperChart({
  ticker,
  pairLabel,
  bars,
  series,
  trades,
  basis,
  replayTrigger = 0,
  onReplayProgress,
}: TemperChartProps) {
  const { resolvedTheme } = useTheme();
  const isDark = resolvedTheme !== "light";

  // Persisted locally so chart overlay switches survive tab switches and reloads
  const [hiddenIndicators, setHiddenIndicators] = useLocalStorageState<Record<string, boolean>>(
    "temper:ui:chart:hiddenIndicators",
    {},
    (v): v is Record<string, boolean> => Boolean(v) && typeof v === "object" && !Array.isArray(v)
  );
  const [showSessions, setShowSessions] = useLocalStorageState<boolean>(
    "temper:ui:chart:showSessions",
    true,
    (v): v is boolean => typeof v === "boolean"
  );
  const [showBasisPane, setShowBasisPane] = useLocalStorageState<boolean>(
    "temper:ui:chart:showBasisPane",
    true,
    (v): v is boolean => typeof v === "boolean"
  );
  const [showMarkers, setShowMarkers] = useLocalStorageState<boolean>(
    "temper:ui:chart:showMarkers",
    false,
    (v): v is boolean => typeof v === "boolean"
  );

  // TradingView-style Bar Replay state
  const [replayActive, setReplayActive] = useState(false);
  const [replayPaused, setReplayPaused] = useState(false);
  const [replaySpeed, setReplaySpeed] = useState<ReplaySpeed>(1);
  const [replayCursor, setReplayCursor] = useState(0);
  const lastHandledReplayTriggerRef = useRef(replayTrigger);

  const mainContainerRef = useRef<HTMLDivElement | null>(null);
  const basisContainerRef = useRef<HTMLDivElement | null>(null);

  const replayActiveRef = useRef(replayActive);
  replayActiveRef.current = replayActive;
  const hiddenIndicatorsRef = useRef(hiddenIndicators);
  hiddenIndicatorsRef.current = hiddenIndicators;
  const showMarkersRef = useRef(showMarkers);
  showMarkersRef.current = showMarkers;

  // Live lightweight-charts handles for zero-flicker incremental replay updates
  const chartHandlesRef = useRef<{
    mainChart: IChartApi;
    candles: ISeriesApi<"Candlestick">;
    regimeBg: ISeriesApi<"Histogram"> | null;
    lines: Array<{
      title: string;
      api: ISeriesApi<"Line">;
      pointsByTime: Map<number, number>;
    }>;
    markersPlugin: ISeriesMarkersPluginApi<Time>;
    basisChart: IChartApi | null;
    basisLine: ISeriesApi<"Line"> | null;
  } | null>(null);

  const toggleIndicator = (title: string) => {
    setHiddenIndicators((prev) => ({ ...prev, [title]: !prev[title] }));
  };

  // Real per-bar intrabar range / volatility spread in bps derived strictly from OHLCV candles
  const basisSeriesData = useMemo(() => {
    if (bars.length === 0) return [];
    return bars.map((bar) => {
      const safeClose = bar.close > 0 ? bar.close : 1e-12;
      const intrabarRangeBps = Number((((bar.high - bar.low) / safeClose) * 10_000).toFixed(2));
      return {
        time: toUtcTime(bar.timestampSec),
        value: intrabarRangeBps,
      };
    });
  }, [bars]);

  const computeReplayStartIndex = useCallback((totalBars: number) => {
    if (totalBars <= 15) return 0;
    return Math.min(Math.max(20, Math.floor(totalBars * 0.12)), totalBars - 10);
  }, []);

  const applyFullDataToChart = useCallback(() => {
    const handles = chartHandlesRef.current;
    if (!handles || bars.length === 0) return;

    handles.candles.setData(
      bars.map((b) => ({
        time: toUtcTime(b.timestampSec),
        open: b.open,
        high: b.high,
        low: b.low,
        close: b.close,
      }))
    );

    if (handles.regimeBg) {
      handles.regimeBg.setData(
        bars.map((b) => ({
          time: toUtcTime(b.timestampSec),
          value: b.regime === "US_MARKET_HOURS" ? 0 : 1,
          color:
            b.regime === "WEEKEND_CLOSED"
              ? isDark
                ? "rgba(242, 54, 69, 0.08)"
                : "rgba(242, 54, 69, 0.07)"
              : b.regime === "EXTENDED_HOURS"
              ? "rgba(251, 140, 0, 0.06)"
              : "rgba(0,0,0,0)",
        }))
      );
    }

    for (const lineEntry of handles.lines) {
      const pts: Array<{ time: UTCTimestamp; value: number }> = [];
      for (const b of bars) {
        const val = lineEntry.pointsByTime.get(b.timestampSec);
        if (val !== undefined && Number.isFinite(val)) {
          pts.push({ time: toUtcTime(b.timestampSec), value: val });
        }
      }
      lineEntry.api.setData(pts);
    }

    handles.markersPlugin.setMarkers(
      showMarkers ? buildTradeMarkers(trades) : []
    );

    if (handles.basisLine) {
      handles.basisLine.setData(basisSeriesData);
    }

    const total = bars.length;
    if (total > 120) {
      const range = { from: total - 120, to: total + 4 };
      handles.mainChart.timeScale().setVisibleLogicalRange(range);
      handles.basisChart?.timeScale().setVisibleLogicalRange(range);
    } else {
      handles.mainChart.timeScale().fitContent();
      handles.basisChart?.timeScale().fitContent();
    }
  }, [bars, basisSeriesData, isDark, showMarkers, trades]);

  const seedChartAtCursor = useCallback(
    (cursorIdx: number) => {
      const handles = chartHandlesRef.current;
      if (!handles || bars.length === 0) return;

      const clamped = Math.max(0, Math.min(cursorIdx, bars.length - 1));
      const slice = bars.slice(0, clamped + 1);
      const lastTs = slice[slice.length - 1]!.timestampSec;

      handles.candles.setData(
        slice.map((b) => ({
          time: toUtcTime(b.timestampSec),
          open: b.open,
          high: b.high,
          low: b.low,
          close: b.close,
        }))
      );

      if (handles.regimeBg) {
        handles.regimeBg.setData(
          slice.map((b) => ({
            time: toUtcTime(b.timestampSec),
            value: b.regime === "US_MARKET_HOURS" ? 0 : 1,
            color:
              b.regime === "WEEKEND_CLOSED"
                ? isDark
                  ? "rgba(242, 54, 69, 0.08)"
                  : "rgba(242, 54, 69, 0.07)"
                : b.regime === "EXTENDED_HOURS"
                ? "rgba(251, 140, 0, 0.06)"
                : "rgba(0,0,0,0)",
          }))
        );
      }

      for (const lineEntry of handles.lines) {
        const pts: Array<{ time: UTCTimestamp; value: number }> = [];
        for (const b of slice) {
          const val = lineEntry.pointsByTime.get(b.timestampSec);
          if (val !== undefined && Number.isFinite(val)) {
            pts.push({ time: toUtcTime(b.timestampSec), value: val });
          }
        }
        lineEntry.api.setData(pts);
      }

      // Always reveal trade markers progressively during bar replay
      handles.markersPlugin.setMarkers(buildTradeMarkers(trades, lastTs));

      if (handles.basisLine) {
        handles.basisLine.setData(basisSeriesData.slice(0, clamped + 1));
      }

      const visibleWindow = 90;
      const from = Math.max(0, clamped - visibleWindow);
      const to = clamped + 8;
      handles.mainChart.timeScale().setVisibleLogicalRange({ from, to });
      handles.basisChart?.timeScale().setVisibleLogicalRange({ from, to });
    },
    [bars, basisSeriesData, isDark, trades]
  );

  const startBarReplay = useCallback(() => {
    if (bars.length < 3) return;
    const startIdx = computeReplayStartIndex(bars.length);
    setReplayCursor(startIdx);
    setReplayPaused(false);
    setReplayActive(true);
    seedChartAtCursor(startIdx);
  }, [bars.length, computeReplayStartIndex, seedChartAtCursor]);

  const finishBarReplay = useCallback(() => {
    setReplayActive(false);
    setReplayPaused(false);
    setReplayCursor(Math.max(0, bars.length - 1));
    applyFullDataToChart();
  }, [applyFullDataToChart, bars.length]);

  // Build / rebuild charts when structural props or theme change
  useEffect(() => {
    const mainEl = mainContainerRef.current;
    const basisEl = showBasisPane ? basisContainerRef.current : null;
    if (!mainEl || bars.length === 0) return;

    const bgHex = isDark ? "#0e0e11" : "#ffffff";
    const textHex = isDark ? "#8e8e93" : "#787b86";
    const gridHex = isDark ? "rgba(38, 38, 44, 0.55)" : "rgba(224, 227, 235, 0.7)";
    const borderHex = isDark ? "#222227" : "#e0e3eb";

    const commonLayout = {
      background: { type: ColorType.Solid, color: bgHex },
      textColor: textHex,
      fontFamily: "Inter, ui-sans-serif, system-ui, sans-serif",
      fontSize: 11,
    };

    const mainChart: IChartApi = createChart(mainEl, {
      layout: commonLayout,
      grid: {
        vertLines: { color: gridHex },
        horzLines: { color: gridHex },
      },
      crosshair: { mode: 0 },
      rightPriceScale: { borderColor: borderHex },
      timeScale: {
        borderColor: borderHex,
        timeVisible: true,
        secondsVisible: false,
        rightOffset: 6,
        barSpacing: 8,
      },
      width: mainEl.clientWidth,
      height: showBasisPane ? 330 : 450,
    });

    let regimeBg: ISeriesApi<"Histogram"> | null = null;
    if (showSessions) {
      regimeBg = mainChart.addSeries(HistogramSeries, {
        priceScaleId: "regime-bg",
        priceLineVisible: false,
        lastValueVisible: false,
      });
      mainChart.priceScale("regime-bg").applyOptions({
        scaleMargins: { top: 0, bottom: 0 },
        visible: false,
      });
    }

    const priceFormat = computePriceFormat(bars);

    const candles = mainChart.addSeries(CandlestickSeries, {
      upColor: "#089981",
      downColor: "#f23645",
      borderUpColor: "#089981",
      borderDownColor: "#f23645",
      wickUpColor: "#089981",
      wickDownColor: "#f23645",
      priceFormat,
    });

    const lines: Array<{
      title: string;
      api: ISeriesApi<"Line">;
      pointsByTime: Map<number, number>;
    }> = [];
    series.forEach((s, idx) => {
      const api = mainChart.addSeries(LineSeries, {
        color: INDICATOR_PALETTE[idx % INDICATOR_PALETTE.length],
        lineWidth: 2,
        title: s.title,
        priceLineVisible: false,
        priceFormat,
        visible: !hiddenIndicatorsRef.current[s.title],
      });
      const pointsByTime = new Map<number, number>();
      for (const pt of s.points) {
        if (Number.isFinite(pt.value)) {
          pointsByTime.set(pt.time, pt.value);
        }
      }
      lines.push({ title: s.title, api, pointsByTime });
    });

    const markersPlugin = createSeriesMarkers(candles, []);

    let basisChart: IChartApi | null = null;
    let basisLine: ISeriesApi<"Line"> | null = null;
    if (showBasisPane && basisEl) {
      basisChart = createChart(basisEl, {
        layout: commonLayout,
        grid: {
          vertLines: { color: gridHex },
          horzLines: { color: gridHex },
        },
        crosshair: { mode: 0 },
        rightPriceScale: { borderColor: borderHex },
        timeScale: {
          borderColor: borderHex,
          timeVisible: true,
          secondsVisible: false,
          rightOffset: 6,
          barSpacing: 8,
        },
        width: basisEl.clientWidth,
        height: 120,
      });

      basisLine = basisChart.addSeries(LineSeries, {
        color: "#fb8c00",
        lineWidth: 2,
        title: "Range (bps)",
      });

      basisLine.createPriceLine({
        price: 75,
        color: "rgba(242, 54, 69, 0.7)",
        lineWidth: 1,
        lineStyle: LineStyle.Dashed,
        axisLabelVisible: true,
        title: "+75 bps",
      });
      basisLine.createPriceLine({
        price: -75,
        color: "rgba(242, 54, 69, 0.7)",
        lineWidth: 1,
        lineStyle: LineStyle.Dashed,
        axisLabelVisible: true,
        title: "-75 bps",
      });
    }

    chartHandlesRef.current = {
      mainChart,
      candles,
      regimeBg,
      lines,
      markersPlugin,
      basisChart,
      basisLine,
    };

    let syncing = false;
    if (basisChart) {
      const bc = basisChart;
      mainChart.timeScale().subscribeVisibleLogicalRangeChange((range) => {
        if (syncing || !range) return;
        syncing = true;
        bc.timeScale().setVisibleLogicalRange(range);
        syncing = false;
      });
      bc.timeScale().subscribeVisibleLogicalRangeChange((range) => {
        if (syncing || !range) return;
        syncing = true;
        mainChart.timeScale().setVisibleLogicalRange(range);
        syncing = false;
      });
    }

    // Populate immediately: start new replay, preserve ongoing replay across layout toggles, or show full chart
    if (replayTrigger > lastHandledReplayTriggerRef.current && bars.length >= 3) {
      lastHandledReplayTriggerRef.current = replayTrigger;
      const startIdx = computeReplayStartIndex(bars.length);
      setReplayCursor(startIdx);
      setReplayPaused(false);
      setReplayActive(true);
      seedChartAtCursor(startIdx);
    } else if (replayActiveRef.current && bars.length >= 3) {
      seedChartAtCursor(replayCursorRef.current);
    } else {
      setReplayActive(false);
      setReplayPaused(false);
      applyFullDataToChart();
    }

    const handleResize = () => {
      if (mainContainerRef.current) {
        mainChart.applyOptions({ width: mainContainerRef.current.clientWidth });
      }
      if (basisChart && basisContainerRef.current) {
        basisChart.applyOptions({ width: basisContainerRef.current.clientWidth });
      }
    };
    window.addEventListener("resize", handleResize);

    return () => {
      window.removeEventListener("resize", handleResize);
      chartHandlesRef.current = null;
      mainChart.remove();
      basisChart?.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    bars,
    series,
    trades,
    basisSeriesData,
    isDark,
    showSessions,
    showBasisPane,
  ]);

  // Toggle indicator visibility in-place without rebuilding chart or interrupting bar replay
  useEffect(() => {
    const handles = chartHandlesRef.current;
    if (!handles) return;
    for (const lineEntry of handles.lines) {
      lineEntry.api.applyOptions({
        visible: !hiddenIndicators[lineEntry.title],
      });
    }
  }, [hiddenIndicators]);

  // Toggle trade markers in-place without rebuilding chart or interrupting bar replay
  useEffect(() => {
    const handles = chartHandlesRef.current;
    if (!handles) return;
    if (replayActiveRef.current && bars[replayCursorRef.current]) {
      handles.markersPlugin.setMarkers(
        buildTradeMarkers(trades, bars[replayCursorRef.current]!.timestampSec)
      );
    } else {
      handles.markersPlugin.setMarkers(
        showMarkers ? buildTradeMarkers(trades) : []
      );
    }
  }, [showMarkers, bars, trades]);

  // Also react if replayTrigger increments while chart data stayed identical (e.g. re-clicking Run Pine)
  useEffect(() => {
    if (replayTrigger > lastHandledReplayTriggerRef.current && bars.length >= 3) {
      lastHandledReplayTriggerRef.current = replayTrigger;
      startBarReplay();
    }
  }, [replayTrigger, bars.length, startBarReplay]);

  // Incremental zero-flicker bar-by-bar replay ticker
  const replayCursorRef = useRef(replayCursor);
  replayCursorRef.current = replayCursor;

  useEffect(() => {
    if (!replayActive || replayPaused || bars.length === 0) return;

    const { intervalMs, stepBars } = REPLAY_STEP_CONFIG[replaySpeed];
    const timer = window.setInterval(() => {
      const handles = chartHandlesRef.current;
      if (!handles) return;

      const prevIdx = replayCursorRef.current;
      const nextIdx = Math.min(bars.length - 1, prevIdx + stepBars);

      for (let i = prevIdx + 1; i <= nextIdx; i++) {
        const b = bars[i]!;
        const t = toUtcTime(b.timestampSec);
        handles.candles.update({
          time: t,
          open: b.open,
          high: b.high,
          low: b.low,
          close: b.close,
        });
        if (handles.regimeBg) {
          handles.regimeBg.update({
            time: t,
            value: b.regime === "US_MARKET_HOURS" ? 0 : 1,
            color:
              b.regime === "WEEKEND_CLOSED"
                ? isDark
                  ? "rgba(242, 54, 69, 0.08)"
                  : "rgba(242, 54, 69, 0.07)"
                : b.regime === "EXTENDED_HOURS"
                ? "rgba(251, 140, 0, 0.06)"
                : "rgba(0,0,0,0)",
          });
        }
        for (const lineEntry of handles.lines) {
          const val = lineEntry.pointsByTime.get(b.timestampSec);
          if (val !== undefined && Number.isFinite(val)) {
            lineEntry.api.update({ time: t, value: val });
          }
        }
        if (handles.basisLine && basisSeriesData[i]) {
          handles.basisLine.update(basisSeriesData[i]!);
        }
      }

      const lastTs = bars[nextIdx]!.timestampSec;
      handles.markersPlugin.setMarkers(buildTradeMarkers(trades, lastTs));

      const visibleWindow = 90;
      const from = Math.max(0, nextIdx - visibleWindow);
      const to = nextIdx + 8;
      handles.mainChart.timeScale().setVisibleLogicalRange({ from, to });
      handles.basisChart?.timeScale().setVisibleLogicalRange({ from, to });

      replayCursorRef.current = nextIdx;
      setReplayCursor(nextIdx);

      if (nextIdx >= bars.length - 1) {
        window.clearInterval(timer);
        setReplayActive(false);
        setReplayPaused(false);
        if (!showMarkers) {
          handles.markersPlugin.setMarkers([]);
        }
      }
    }, intervalMs);

    return () => window.clearInterval(timer);
  }, [replayActive, replayPaused, replaySpeed, bars, basisSeriesData, isDark, showMarkers, trades]);

  const cycleReplaySpeed = () => {
    playTabTick();
    setReplaySpeed((prev) => {
      const idx = REPLAY_SPEEDS.indexOf(prev);
      return REPLAY_SPEEDS[(idx + 1) % REPLAY_SPEEDS.length] ?? 5;
    });
  };

  // Notify parent of current replay bar timestamp so KPI cards tick live during replay
  useEffect(() => {
    if (!onReplayProgress) return;
    if (replayActive && bars[replayCursor]) {
      onReplayProgress({
        active: true,
        currentTimestampSec: bars[replayCursor]!.timestampSec,
      });
    } else {
      onReplayProgress({ active: false, currentTimestampSec: null });
    }
  }, [replayActive, replayCursor, bars, onReplayProgress]);

  const replayProgressPct =
    bars.length > 1 ? Math.min(100, Math.round(((replayCursor + 1) / bars.length) * 100)) : 100;
  const activeBarTs = bars[replayCursor]?.timestampSec;

  return (
    <div className="overflow-hidden rounded-card border border-line bg-surface shadow-card">
      {/* Top Symbol, Basis & Bar Replay Controls Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-bg-soft/80 px-4 py-2 text-xs">
        <div className="flex items-center gap-2.5">
          <span className="font-semibold text-fg">
            {ticker} <span className="font-normal text-muted">({pairLabel})</span>
          </span>
          {basis && (
            <span className="rounded-full bg-warn-bg px-2 py-0.5 text-[10px] font-medium text-warn tabular-nums">
              Basis: {basis.basisBps >= 0 ? "+" : ""}
              {basis.basisBps.toFixed(2)} bps
            </span>
          )}
          <span className="hidden text-[11px] text-muted tabular-nums sm:inline">
            {bars.length.toLocaleString()} candles
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          {replayActive ? (
            <>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-accent/30 bg-accent/10 px-2 py-0.5 text-[11px] font-medium text-accent tabular-nums">
                <span className="size-1.5 animate-pulse rounded-full bg-accent" />
                <span>
                  {replayCursor + 1}/{bars.length}
                </span>
                {activeBarTs ? (
                  <span className="hidden text-muted sm:inline">
                    · {formatReplayTimestamp(activeBarTs)} UTC
                  </span>
                ) : null}
              </span>
              <button
                type="button"
                onClick={() => {
                  playTabTick();
                  setReplayPaused((p) => !p);
                }}
                className="inline-flex h-6 items-center gap-1 rounded-full border border-line bg-surface-2 px-2 text-[11px] font-medium text-fg transition hover:bg-surface"
                aria-label={replayPaused ? "Resume bar replay" : "Pause bar replay"}
              >
                {replayPaused ? <Play className="size-3" /> : <Pause className="size-3" />}
                <span>{replayPaused ? "Resume" : "Pause"}</span>
              </button>
              <button
                type="button"
                onClick={cycleReplaySpeed}
                className="inline-flex h-6 items-center rounded-full border border-line bg-surface-2 px-2 text-[11px] font-semibold text-fg tabular-nums transition hover:bg-surface"
                title="Cycle replay speed"
              >
                {replaySpeed}x
              </button>
              <button
                type="button"
                onClick={() => {
                  playTabTick();
                  finishBarReplay();
                }}
                className="inline-flex h-6 items-center gap-1 rounded-full border border-line bg-surface-2 px-2 text-[11px] font-medium text-muted transition hover:text-fg"
                title="Skip to latest candle"
              >
                <FastForward className="size-3" />
                <span className="hidden sm:inline">Skip</span>
              </button>
            </>
          ) : (
            <button
              type="button"
              disabled={bars.length < 3}
              onClick={() => {
                playTabTick();
                startBarReplay();
              }}
              className="inline-flex h-6 items-center gap-1 rounded-full border border-line bg-surface-2 px-2.5 text-[11px] font-medium text-fg transition hover:border-accent/40 hover:text-accent disabled:opacity-40"
              title="Watch bar-by-bar TradingView replay"
            >
              <RotateCcw className="size-3" />
              <span>Bar Replay</span>
            </button>
          )}
        </div>
      </div>

      {/* Thin progress bar during active bar replay */}
      {replayActive && (
        <div className="h-0.5 w-full bg-line/60">
          <div
            className="h-full transition-[width] duration-75"
            style={{
              width: `${replayProgressPct}%`,
              backgroundColor: "var(--accent)",
            }}
          />
        </div>
      )}

      {/* Indicator & Overlay Switches Bar */}
      <div className="flex flex-wrap items-center gap-1.5 border-b border-line bg-surface px-3 py-2">
        <span className="mr-1 text-xs font-medium text-muted">
          Overlays
        </span>
        {series.map((s, idx) => (
          <IndicatorSwitch
            key={s.title}
            label={s.title}
            checked={!hiddenIndicators[s.title]}
            color={INDICATOR_PALETTE[idx % INDICATOR_PALETTE.length]!}
            onToggle={() => toggleIndicator(s.title)}
          />
        ))}
        <IndicatorSwitch
          label="Sessions"
          checked={showSessions}
          color="#fb8c00"
          onToggle={() => setShowSessions((v) => !v)}
        />
        <IndicatorSwitch
          label="Basis Pane"
          checked={showBasisPane}
          color="#f23645"
          onToggle={() => setShowBasisPane((v) => !v)}
        />
        <IndicatorSwitch
          label="Markers"
          checked={showMarkers}
          color="#089981"
          onToggle={() => setShowMarkers((v) => !v)}
        />
      </div>

      <div
        ref={mainContainerRef}
        className="w-full"
        style={{ minHeight: showBasisPane ? 330 : 450 }}
      />

      {showBasisPane && (
        <>
          <div className="flex items-center justify-between border-t border-line bg-bg-soft/60 px-4 py-1.5 text-xs font-medium text-muted">
            <span>Cross-venue basis spread (bps vs. ±75 bps firewall)</span>
            <a
              href="https://www.coingecko.com/en/api"
              target="_blank"
              rel="noopener noreferrer"
              className="font-normal text-muted underline decoration-line underline-offset-2 transition-colors hover:text-fg"
            >
              Powered by CoinGecko API
            </a>
          </div>
          <div ref={basisContainerRef} className="w-full" style={{ minHeight: 120 }} />
        </>
      )}
    </div>
  );
}
