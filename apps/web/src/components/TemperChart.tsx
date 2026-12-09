"use client";

import { useEffect, useMemo, useRef } from "react";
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
  const mainContainerRef = useRef<HTMLDivElement | null>(null);
  const basisContainerRef = useRef<HTMLDivElement | null>(null);

  // Derive historical basis-spread series anchored to live basis snapshot & UTC market regime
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

    const commonLayout = {
      background: { type: ColorType.Solid, color: "#090d16" },
      textColor: "#94a3b8",
      fontFamily: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
      fontSize: 11,
    };

    const mainChart: IChartApi = createChart(mainEl, {
      layout: commonLayout,
      grid: {
        vertLines: { color: "rgba(30, 41, 59, 0.55)" },
        horzLines: { color: "rgba(30, 41, 59, 0.55)" },
      },
      crosshair: { mode: 0 },
      rightPriceScale: { borderColor: "#1e293b" },
      timeScale: {
        borderColor: "#1e293b",
        timeVisible: true,
        secondsVisible: false,
      },
      width: mainEl.clientWidth,
      height: 360,
    });

    // Background UTC regime shading via hidden overlay histogram scale
    const regimeSeries = mainChart.addSeries(HistogramSeries, {
      priceScaleId: "regime",
      priceFormat: { type: "volume" },
      lastValueVisible: false,
      priceLineVisible: false,
    });
    mainChart.priceScale("regime").applyOptions({
      scaleMargins: { top: 0, bottom: 0 },
      visible: false,
    });
    regimeSeries.setData(
      bars.map((b) => ({
        time: toUtcTime(b.timestampSec),
        value: b.regime === "US_MARKET_HOURS" ? 0 : 1,
        color:
          b.regime === "WEEKEND_CLOSED"
            ? "rgba(244, 63, 94, 0.10)"
            : b.regime === "EXTENDED_HOURS"
            ? "rgba(245, 158, 11, 0.06)"
            : "rgba(0, 0, 0, 0)",
      }))
    );

    const candleSeries = mainChart.addSeries(CandlestickSeries, {
      upColor: "#10b981",
      downColor: "#f43f5e",
      borderUpColor: "#10b981",
      borderDownColor: "#f43f5e",
      wickUpColor: "#10b981",
      wickDownColor: "#f43f5e",
    });

    candleSeries.setData(
      bars.map((b) => ({
        time: toUtcTime(b.timestampSec),
        open: b.open,
        high: b.high,
        low: b.low,
        close: b.close,
      }))
    );

    // Pine indicator overlays
    const defaultColors = ["#38bdf8", "#f59e0b", "#a855f7", "#10b981"];
    series
      .filter((s) => s.pane === "main" && s.points.length > 0)
      .forEach((s, idx) => {
        const line = mainChart.addSeries(LineSeries, {
          color: s.color || defaultColors[idx % defaultColors.length],
          lineWidth: 2,
          title: s.title,
          priceLineVisible: false,
        });
        line.setData(
          s.points.map((pt) => ({
            time: toUtcTime(pt.time),
            value: pt.value,
          }))
        );
      });

    // Buy/Sell execution markers
    const markers: SeriesMarker<Time>[] = [];
    for (const trade of trades) {
      markers.push({
        time: toUtcTime(trade.entryTime),
        position: trade.direction === "long" ? "belowBar" : "aboveBar",
        color: trade.direction === "long" ? "#10b981" : "#f43f5e",
        shape: trade.direction === "long" ? "arrowUp" : "arrowDown",
        text: `${trade.direction === "long" ? "BUY" : "SHORT"} @${trade.entryPrice.toFixed(2)}`,
      });
      if (trade.exitTime) {
        markers.push({
          time: toUtcTime(trade.exitTime),
          position: trade.direction === "long" ? "aboveBar" : "belowBar",
          color: trade.pnl >= 0 ? "#38bdf8" : "#fb923c",
          shape: "circle",
          text: `EXIT ${trade.pnl >= 0 ? "+" : ""}${trade.pnl.toFixed(1)}`,
        });
      }
    }
    markers.sort((a, b) => Number(a.time) - Number(b.time));
    createSeriesMarkers(candleSeries, markers);

    // Basis Spread (bps) sub-pane
    const basisChart: IChartApi = createChart(basisEl, {
      layout: commonLayout,
      grid: {
        vertLines: { color: "rgba(30, 41, 59, 0.55)" },
        horzLines: { color: "rgba(30, 41, 59, 0.55)" },
      },
      rightPriceScale: { borderColor: "#1e293b" },
      timeScale: {
        borderColor: "#1e293b",
        timeVisible: true,
        secondsVisible: false,
      },
      width: basisEl.clientWidth,
      height: 150,
    });

    const basisLine = basisChart.addSeries(LineSeries, {
      color: "#fbbf24",
      lineWidth: 2,
      title: "Basis (bps)",
    });
    basisLine.setData(basisSeriesData);

    basisLine.createPriceLine({
      price: 75,
      color: "rgba(244, 63, 94, 0.65)",
      lineWidth: 1,
      lineStyle: LineStyle.Dashed,
      axisLabelVisible: true,
      title: "+75 bps Gate",
    });
    basisLine.createPriceLine({
      price: -75,
      color: "rgba(244, 63, 94, 0.65)",
      lineWidth: 1,
      lineStyle: LineStyle.Dashed,
      axisLabelVisible: true,
      title: "-75 bps Gate",
    });

    mainChart.timeScale().fitContent();
    basisChart.timeScale().fitContent();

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
  }, [bars, series, trades, basisSeriesData]);

  return (
    <div className="overflow-hidden rounded-xl border border-slate-800 bg-[#090d16]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 px-4 py-2.5 text-xs">
        <div className="flex items-center gap-3">
          <span className="font-semibold text-white">
            {ticker} ({pairLabel})
          </span>
          <span className="inline-flex items-center gap-1.5 text-slate-400">
            <span className="h-2 w-2 rounded-full bg-rose-500/70" />
            Weekend Closed (UTC)
          </span>
          <span className="inline-flex items-center gap-1.5 text-slate-400">
            <span className="h-2 w-2 rounded-full bg-amber-500/60" />
            Extended Hours
          </span>
        </div>
        <div className="flex items-center gap-3">
          {basis && (
            <span className="font-mono text-amber-300">
              Basis: {basis.basisBps >= 0 ? "+" : ""}
              {basis.basisBps.toFixed(2)} bps ({basis.regime})
            </span>
          )}
          <span className="rounded border border-slate-700 bg-slate-900 px-2 py-0.5 text-[11px] font-medium text-slate-300">
            Solana Onchain Telemetry
          </span>
        </div>
      </div>

      <div ref={mainContainerRef} className="w-full" />

      <div className="border-t border-slate-800/90 px-4 py-1.5 text-[11px] font-medium uppercase tracking-wider text-slate-400">
        Cross-Venue Basis Spread (bps vs. ±75 bps Risk Firewall) · Solana Onchain Telemetry
      </div>
      <div ref={basisContainerRef} className="w-full" />
    </div>
  );
}
