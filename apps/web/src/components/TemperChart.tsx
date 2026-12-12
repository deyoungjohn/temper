"use client";

import { useEffect, useMemo, useRef } from "react";
import { useLocalStorageState } from "@/lib/use-local-state";
import { useTheme } from "next-themes";
import {
  CandlestickSeries,
  ColorType,
  HistogramSeries,
  LineSeries,
  LineStyle,
  createChart,
  createSeriesMarkers,
  type IChartApi,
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
}

const INDICATOR_PALETTE = ["#2962ff", "#fb8c00", "#7b61ff", "#089981"];

function toUtcTime(sec: number): UTCTimestamp {
  return sec as UTCTimestamp;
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

  const mainContainerRef = useRef<HTMLDivElement | null>(null);
  const basisContainerRef = useRef<HTMLDivElement | null>(null);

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

    // Optional weekend / extended-hours background shading
    if (showSessions) {
      const regimeBg = mainChart.addSeries(HistogramSeries, {
        priceScaleId: "regime-bg",
        priceLineVisible: false,
        lastValueVisible: false,
      });
      mainChart.priceScale("regime-bg").applyOptions({
        scaleMargins: { top: 0, bottom: 0 },
        visible: false,
      });
      regimeBg.setData(
        bars.map((b) => ({
          time: toUtcTime(b.timestampSec),
          value: b.regime === "US_MARKET_HOURS" ? 0 : 1,
          color:
            b.regime === "WEEKEND_CLOSED"
              ? isDark
                ? "rgba(242, 54, 69, 0.08)"
                : "rgba(242, 54, 69, 0.07)"
              : b.regime === "EXTENDED_HOURS"
              ? isDark
                ? "rgba(251, 140, 0, 0.06)"
                : "rgba(251, 140, 0, 0.06)"
              : "rgba(0,0,0,0)",
        }))
      );
    }

    const priceFormat = computePriceFormat(bars);

    // TradingView official Bull (#089981) & Bear (#F23645) candlesticks
    const candles = mainChart.addSeries(CandlestickSeries, {
      upColor: "#089981",
      downColor: "#f23645",
      borderUpColor: "#089981",
      borderDownColor: "#f23645",
      wickUpColor: "#089981",
      wickDownColor: "#f23645",
      priceFormat,
    });
    candles.setData(
      bars.map((b) => ({
        time: toUtcTime(b.timestampSec),
        open: b.open,
        high: b.high,
        low: b.low,
        close: b.close,
      }))
    );

    // Individual toggleable Pine overlay indicators
    series.forEach((s, idx) => {
      if (hiddenIndicators[s.title]) return;
      const line = mainChart.addSeries(LineSeries, {
        color: INDICATOR_PALETTE[idx % INDICATOR_PALETTE.length],
        lineWidth: 2,
        title: s.title,
        priceLineVisible: false,
        priceFormat,
      });
      const validPoints = s.points
        .filter((pt) => Number.isFinite(pt.value))
        .map((pt) => ({
          time: toUtcTime(pt.time),
          value: pt.value,
        }));
      if (validPoints.length > 0) {
        line.setData(validPoints);
      }
    });

    // Optional clean arrow-only trade markers
    if (showMarkers && trades.length > 0) {
      const markers: SeriesMarker<Time>[] = [];
      for (const t of trades.slice(-20)) {
        markers.push({
          time: toUtcTime(t.entryTime),
          position: "belowBar",
          color: "#089981",
          shape: "arrowUp",
          size: 0.8,
        });
        markers.push({
          time: toUtcTime(t.exitTime),
          position: "aboveBar",
          color: t.pnl >= 0 ? "#2962ff" : "#f23645",
          shape: "arrowDown",
          size: 0.8,
        });
      }
      markers.sort((a, b) => Number(a.time) - Number(b.time));
      createSeriesMarkers(candles, markers);
    }

    let basisChart: IChartApi | null = null;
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

      const basisLine = basisChart.addSeries(LineSeries, {
        color: "#fb8c00",
        lineWidth: 2,
        title: "Range (bps)",
      });
      basisLine.setData(basisSeriesData);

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

    const total = bars.length;
    if (total > 120) {
      const range = { from: total - 120, to: total + 4 };
      mainChart.timeScale().setVisibleLogicalRange(range);
      basisChart?.timeScale().setVisibleLogicalRange(range);
    } else {
      mainChart.timeScale().fitContent();
      basisChart?.timeScale().fitContent();
    }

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
      mainChart.remove();
      basisChart?.remove();
    };
  }, [
    bars,
    series,
    trades,
    basisSeriesData,
    isDark,
    showMarkers,
    showSessions,
    showBasisPane,
    hiddenIndicators,
  ]);

  return (
    <div className="overflow-hidden rounded-card border border-line bg-surface shadow-card">
      {/* Top Symbol & Basis Header */}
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
        </div>
        <span className="text-[11px] text-muted">Solana Onchain Telemetry</span>
      </div>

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
            <span className="font-normal">Solana onchain telemetry</span>
          </div>
          <div ref={basisContainerRef} className="w-full" style={{ minHeight: 120 }} />
        </>
      )}
    </div>
  );
}
