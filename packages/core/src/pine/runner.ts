import { Session, type EngineError, type RenderSeries, type Trade } from "openpinescript";
import type {
  PineCandle,
  PineEngineError,
  PineExecutionResult,
  PineOpenPosition,
  PinePerformanceSummary,
  PineRunOptions,
  PineSeriesOutput,
  PineSeriesPoint,
  PineTradeOutput,
} from "./types.js";

function finite(v: number | undefined | null): number {
  return typeof v === "number" && Number.isFinite(v) ? v : 0;
}

function toPineTimeframe(tf: string | undefined): string {
  switch (tf) {
    case "5m":
      return "5";
    case "15m":
      return "15";
    case "1h":
      return "60";
    case "1d":
      return "D";
    default:
      return tf ?? "60";
  }
}

function mapEngineError(err: EngineError): PineEngineError {
  return {
    phase: err.phase,
    line: err.line,
    col: err.col,
    bar: err.bar,
    message: err.message,
    severity: err.severity,
  };
}

function mapSeries(series: RenderSeries[], candles: PineCandle[]): PineSeriesOutput[] {
  const outputs: PineSeriesOutput[] = [];

  for (const s of series) {
    if (s.type !== "line") continue;
    const points: PineSeriesPoint[] = [];

    for (let i = 0; i < s.data.length && i < candles.length; i++) {
      const pt = s.data[i];
      const candle = candles[i];
      if (!pt || !candle) continue;
      if ("value" in pt && typeof pt.value === "number" && Number.isFinite(pt.value)) {
        points.push({
          time: candle.time,
          value: pt.value,
          color: pt.color,
        });
      }
    }

    outputs.push({
      id: s.id,
      title: s.title,
      pane: s.pane,
      color: s.color,
      points,
    });
  }

  return outputs;
}

function mapTrades(trades: Trade[]): PineTradeOutput[] {
  return trades.map((t) => ({
    id: t.id,
    entryId: t.entryId,
    direction: t.direction,
    entryTime: Math.floor(t.entryTime / 1000),
    entryPrice: t.entryPrice,
    exitTime: Math.floor(t.exitTime / 1000),
    exitPrice: t.exitPrice,
    qty: t.qty,
    pnl: t.pnl,
    entryBarIndex: t.entryBarIndex,
    exitBarIndex: t.exitBarIndex,
    commission: t.commission,
  }));
}


function mapOpenPosition(rawPos: unknown): PineOpenPosition | null {
  if (!rawPos || typeof rawPos !== "object") return null;
  const pos = rawPos as {
    size?: number;
    avgPrice?: number;
    entryTime?: number;
    entryBarIndex?: number;
    entryId?: string;
  };
  if (typeof pos.size !== "number" || pos.size === 0 || typeof pos.entryTime !== "number") {
    return null;
  }
  return {
    size: pos.size,
    avgPrice: typeof pos.avgPrice === "number" ? pos.avgPrice : 0,
    entryTime: pos.entryTime >= 1e12 ? Math.floor(pos.entryTime / 1000) : pos.entryTime,
    entryBarIndex: pos.entryBarIndex,
    entryId: pos.entryId,
  };
}

export function runPineBacktest(
  source: string,
  candles: PineCandle[],
  options: PineRunOptions = {}
): PineExecutionResult {
  const session = new Session();
  session.setChart({
    symbol: options.symbol ?? "NVDAx/USDC",
    timeframe: toPineTimeframe(options.timeframe),
    timezone: options.timezone ?? "UTC",
    currency: options.currency ?? "USDC",
  });

  const compiled = session.compile(source);
  const compileErrors = compiled.errors.map(mapEngineError);

  if (compileErrors.some((e) => e.severity === "error")) {
    return {
      ok: false,
      meta: compiled.meta ? { title: compiled.meta.title, type: compiled.meta.kind } : null,
      barsProcessed: 0,
      series: [],
      trades: [],
      openPosition: null,
      performance: null,
      equity: [],
      compileErrors,
      runtimeErrors: [],
      warnings: [],
    };
  }

  // OpenPineScript quantizes order fills to 0.01 mintick; scale sub-dollar assets (e.g. fractional equity tokens) up cleanly
  const positiveCloses = candles
    .map((c) => c.close)
    .filter((v) => Number.isFinite(v) && v > 0)
    .sort((a, b) => a - b);
  const medianClose = positiveCloses[Math.floor(positiveCloses.length / 2)] ?? 100;
  const priceScale =
    medianClose > 0 && medianClose < 1
      ? Math.pow(10, Math.min(10, Math.max(0, Math.ceil(2 - Math.log10(medianClose)))))
      : 1;

  const msCandles = candles.map((c) => ({
    ...c,
    time: c.time < 1e12 ? c.time * 1000 : c.time,
    open: c.open * priceScale,
    high: c.high * priceScale,
    low: c.low * priceScale,
    close: c.close * priceScale,
  }));
  const sim = session.runHistory(msCandles);
  const runtimeErrors = sim.errors.map(mapEngineError);

  let performance: PinePerformanceSummary | null = null;
  if (sim.performance) {
    performance = {
      netProfit: finite(sim.performance.all.netProfit),
      netProfitPercent: finite(sim.performance.all.netProfitPercent),
      maxDrawdown: finite(sim.performance.all.maxDrawdown),
      maxDrawdownPercent: finite(sim.performance.all.maxDrawdownPercent),
      profitFactor: finite(sim.performance.all.profitFactor),
      closedTrades: finite(sim.performance.all.closedTrades),
      winRate: finite(sim.performance.all.percentProfitable),
      commissionPaid: finite(sim.performance.all.commissionPaid),
      sharpeRatio: finite(sim.performance.sharpeRatio),
    };
  } else if (sim.summary) {
    performance = {
      netProfit: finite(sim.summary.netProfit),
      netProfitPercent: 0,
      maxDrawdown: 0,
      maxDrawdownPercent: 0,
      profitFactor: 0,
      closedTrades: finite(sim.summary.closedTrades),
      winRate: finite(sim.summary.winRate),
      commissionPaid: 0,
      sharpeRatio: 0,
    };
  }

  return {
    ok: runtimeErrors.every((e) => e.severity !== "error"),
    meta: sim.meta ? { title: sim.meta.title, type: sim.meta.kind } : null,
    barsProcessed: sim.barsProcessed,
    series: mapSeries(sim.series, candles).map((s) =>
      priceScale === 1
        ? s
        : { ...s, points: s.points.map((pt) => ({ ...pt, value: pt.value / priceScale })) }
    ),
    trades: mapTrades(sim.trades as Trade[]).map((tr) =>
      priceScale === 1
        ? tr
        : {
            ...tr,
            entryPrice: tr.entryPrice / priceScale,
            exitPrice: tr.exitPrice / priceScale,
            qty: tr.qty * priceScale,
          }
    ),
    openPosition: (() => {
      const pos = mapOpenPosition((sim as { position?: unknown }).position);
      if (!pos || priceScale === 1) return pos;
      return {
        ...pos,
        avgPrice: pos.avgPrice / priceScale,
        size: pos.size * priceScale,
      };
    })(),
    performance,
    equity: sim.equity.map((pt) => ({
      time: pt.time >= 1e12 ? Math.floor(pt.time / 1000) : pt.time,
      equity: pt.equity,
      openPL: pt.openPL,
    })),
    compileErrors,
    runtimeErrors,
    warnings: sim.warnings ?? [],
  };
}
