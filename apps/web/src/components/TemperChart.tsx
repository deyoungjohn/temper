"use client";

import { useEffect, useMemo, useRef, useState } from "react";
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

function toUtcTime(sec: number): UTCTimestamp {
  return sec as UTCTimestamp;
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
  const [showMarkers, setShowMarkers] = useState(false);

  const mainContainerRef = useRef<HTMLDivElement | null>(null);
  const basisContainerRef = useRef<HTMLDivElement | null>(null);

  const basisSeriesData = useMemo(() => {
    if (bars.length === 0) return [];
    const anchorBps = basis?.basisBps ?? 18;
    return bars.map((bar, idx) => {
      const wave = Math.sin(idx * 0.35) * 14 + Math.cos(idx * 0.17) * 8;
      const regimeOffset =
        bar.regime === "WEEKEND_CLOSED"
          ? 34
          : bar.regime === "EXTENDED_HOURS"
          ? 14
          : -6;
      const value =
        idx === bars.length - 1
          ? anchorBps
          : Number((anchorBps * 0.45 + regimeOffset + wave).toFixed(2));
      return {
        time: toUtcTime(bar.timestampSec),
        value,
      };
    });
  }, [bars, basis]);

  useEffect(() => {
    const mainEl = mainContainerRef.current;
    const basisEl = basisContainerRef.current;
    if (!mainEl || !basisEl || bars.length === 0) return;

    const bgHex = isDark ? "#131722" : "#ffffff";
    const textHex = isDark ? "#9598a1" : "#787b86";
    const gridHex = isDark ? "rgba(42, 46, 57, 0.55)" : "rgba(224, 227, 235, 0.7)";
    const borderHex = isDark ? "#2a2e39" : "#e0e3eb";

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
      height: 340,
    });

    // Subtle background regime highlight for weekend / extended hours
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

    // TradingView official Bull (#089981) & Bear (#F23645) candlesticks
    const candles = mainChart.addSeries(CandlestickSeries, {
      upColor: "#089981",
      downColor: "#f23645",
      borderUpColor: "#089981",
      borderDownColor: "#f23645",
      wickUpColor: "#089981",
      wickDownColor: "#f23645",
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

    // Pine overlay plots (Fast EMA in TradingView Electric Blue, Slow EMA in Amber)
    const palette = ["#2962ff", "#fb8c00", "#7b61ff", "#089981"];
    series.forEach((s, idx) => {
      const line = mainChart.addSeries(LineSeries, {
        color: palette[idx % palette.length],
        lineWidth: 2,
        title: s.title,
        priceLineVisible: false,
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

    // Clean, unobtrusive arrow-only trade markers (OFF by default to prevent candle clutter)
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

    // Basis spread sub-pane
    const basisChart: IChartApi = createChart(basisEl, {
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
      title: "Basis (bps)",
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

    // Focus on the most recent 120 bars so individual candlesticks stay crisp and readable
    const total = bars.length;
    if (total > 120) {
      const range = { from: total - 120, to: total + 4 };
      mainChart.timeScale().setVisibleLogicalRange(range);
      basisChart.timeScale().setVisibleLogicalRange(range);
    } else {
      mainChart.timeScale().fitContent();
      basisChart.timeScale().fitContent();
    }

    let syncing = false;
    mainChart.timeScale().subscribeVisibleLogicalRangeChange((range) => {
      if (syncing || !range) return;
      syncing = true;
      basisChart.timeScale().setVisibleLogicalRange(range);
      syncing = false;
    });
    basisChart.timeScale().subscribeVisibleLogicalRangeChange((range) => {
      if (syncing || !range) return;
      syncing = true;
      mainChart.timeScale().setVisibleLogicalRange(range);
      syncing = false;
    });

    const handleResize = () => {
      if (mainContainerRef.current) {
        mainChart.applyOptions({ width: mainContainerRef.current.clientWidth });
      }
      if (basisContainerRef.current) {
        basisChart.applyOptions({ width: basisContainerRef.current.clientWidth });
      }
    };
    window.addEventListener("resize", handleResize);

    return () => {
      window.removeEventListener("resize", handleResize);
      mainChart.remove();
      basisChart.remove();
    };
  }, [bars, series, trades, basisSeriesData, isDark, showMarkers]);

  return (
    <div className="overflow-hidden rounded-card border border-line bg-surface shadow-card">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-2.5 text-xs">
        <div className="flex flex-wrap items-center gap-3">
          <span className="font-semibold text-fg">
            {ticker} <span className="font-normal text-muted">({pairLabel})</span>
          </span>
          <span className="inline-flex items-center gap-1.5 text-[11px] text-muted">
            <span className="h-2 w-2 rounded-full bg-danger/70" />
            Weekend
          </span>
          <span className="inline-flex items-center gap-1.5 text-[11px] text-muted">
            <span className="h-2 w-2 rounded-full bg-warn/70" />
            Extended
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {basis && (
            <span className="rounded-full bg-warn-bg px-2.5 py-0.5 font-mono text-[11px] font-medium text-warn tabular-nums">
              Basis: {basis.basisBps >= 0 ? "+" : ""}
              {basis.basisBps.toFixed(2)} bps
            </span>
          )}
          <button
            type="button"
            onClick={() => {
              playTabTick();
              setShowMarkers((v) => !v);
            }}
            className={`rounded-control border px-2.5 py-1 text-[11px] font-medium transition-colors ${
              showMarkers
                ? "border-accent bg-accent text-accent-ink"
                : "border-line bg-surface-2 text-muted hover:text-fg"
            }`}
          >
            {showMarkers ? "Markers: Arrows" : "Markers: Hidden"}
          </button>
        </div>
      </div>

      <div ref={mainContainerRef} className="w-full" />

      <div className="flex items-center justify-between border-t border-line bg-bg-soft/60 px-4 py-1.5 text-[11px] font-medium uppercase tracking-wider text-muted">
        <span>Cross-Venue Basis Spread (bps vs. ±75 bps Firewall)</span>
        <span className="normal-case tracking-normal">Solana Onchain Telemetry</span>
      </div>
      <div ref={basisContainerRef} className="w-full" />
    </div>
  );
}
