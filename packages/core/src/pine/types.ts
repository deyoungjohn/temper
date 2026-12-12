export interface PineCandle {
  time: number; // Unix timestamp in seconds (UTC)
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface PineSeriesPoint {
  time: number;
  value: number;
  color?: string;
}

export interface PineSeriesOutput {
  id: string;
  title: string;
  pane: "main" | "sub";
  color?: string;
  points: PineSeriesPoint[];
}

export interface PineTradeOutput {
  id: string;
  entryId?: string;
  direction: "long" | "short";
  entryTime: number;
  entryPrice: number;
  exitTime: number;
  exitPrice: number;
  qty: number;
  pnl: number;
  entryBarIndex?: number;
  exitBarIndex?: number;
  commission?: number;
}

export interface PineOpenPosition {
  size: number;
  avgPrice: number;
  entryTime: number; // Unix timestamp in seconds (UTC)
  entryBarIndex?: number;
  entryId?: string;
}

export interface PineEngineError {
  phase: "parse" | "transpile" | "runtime";
  line?: number;
  col?: number;
  bar?: number;
  message: string;
  severity: "error" | "warning";
}

export interface PinePerformanceSummary {
  netProfit: number;
  netProfitPercent: number;
  maxDrawdown: number;
  maxDrawdownPercent: number;
  profitFactor: number;
  closedTrades: number;
  winRate: number;
  commissionPaid: number;
  sharpeRatio: number;
}

export interface PineEquityPoint {
  time: number;
  equity: number;
  openPL: number;
}

export interface PineExecutionResult {
  ok: boolean;
  meta: {
    title?: string;
    type?: string;
  } | null;
  barsProcessed: number;
  series: PineSeriesOutput[];
  trades: PineTradeOutput[];
  openPosition?: PineOpenPosition | null;
  performance: PinePerformanceSummary | null;
  equity: PineEquityPoint[];
  compileErrors: PineEngineError[];
  runtimeErrors: PineEngineError[];
  warnings: string[];
}

export interface PineRunOptions {
  symbol?: string;
  timeframe?: "5m" | "15m" | "1h" | "1d" | string;
  timezone?: string;
  currency?: string;
}

export interface PinePreset {
  id: string;
  name: string;
  description: string;
  expectedLintStatus: "CLEAN" | "WARN" | "BLOCKED";
  recommendedTimeframe?: "5m" | "15m" | "1h" | "1d";
  source: string;
}
