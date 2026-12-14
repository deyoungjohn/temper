export type PineDirectionHint = "AUTO" | "BUY" | "SELL";
export type PineTimeframeHint = "5m" | "15m" | "1h" | "1d";

export interface PineLeverHints {
  tradeDirection: PineDirectionHint;
  hasBuySignals: boolean;
  hasSellSignals: boolean;
  timeframeHint: PineTimeframeHint | null;
  frequencySecHint: number | null;
  orderUsdHint: number | null;
  maxDrawdownPctHint: number | null;
}

export interface PineLeverConflict {
  field: "direction" | "schedule";
  message: string;
}

function stripLineComments(source: string): string {
  return source
    .split(/\r?\n/)
    .map((line) => {
      const idx = line.indexOf("//");
      return idx >= 0 ? line.slice(0, idx) : line;
    })
    .join("\n");
}

function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

/**
 * Extracts terminal lever hints from any Pine Script source so uploaded/pasted scripts
 * automatically sync Trade Direction, Schedule, Order Size, and Drawdown Kill Switch.
 */
export function extractPineLeverHints(source: string): PineLeverHints {
  const code = stripLineComments(source);

  const hasLongEntry =
    /\bstrategy\.long\b/.test(code) ||
    /\bstrategy\.entry\s*\([^)]*,\s*true\b/.test(code);
  const hasShortEntry =
    /\bstrategy\.short\b/.test(code) ||
    /\bstrategy\.entry\s*\([^)]*,\s*false\b/.test(code);
  const hasExitOrClose =
    /\bstrategy\.close\s*\(/.test(code) ||
    /\bstrategy\.close_all\s*\(/.test(code) ||
    /\bstrategy\.exit\s*\(/.test(code);

  const hasBuySignals = hasLongEntry;
  const hasSellSignals = hasShortEntry || (hasLongEntry && hasExitOrClose);

  let tradeDirection: PineDirectionHint = "AUTO";
  if (hasBuySignals && hasSellSignals) {
    tradeDirection = "AUTO";
  } else if (hasBuySignals && !hasSellSignals) {
    tradeDirection = "BUY";
  } else if (hasSellSignals && !hasBuySignals) {
    tradeDirection = "SELL";
  }

  // Timeframe / cadence hints from comments (e.g. "5m", "every 5 mins") or request.security(...)
  let timeframeHint: PineTimeframeHint | null = null;
  let frequencySecHint: number | null = null;

  const explicitEveryMatch = source.match(
    /\bevery\s+(\d+)\s*(s|sec|secs|second|seconds|m|min|mins|minute|minutes|h|hr|hrs|hour|hours)\b/i
  );
  if (explicitEveryMatch) {
    const qty = Number(explicitEveryMatch[1]);
    const unit = explicitEveryMatch[2]!.toLowerCase();
    if (Number.isFinite(qty) && qty > 0) {
      if (unit.startsWith("s")) frequencySecHint = clamp(qty, 15, 3600);
      else if (unit.startsWith("m")) frequencySecHint = clamp(qty * 60, 60, 86400);
      else if (unit.startsWith("h")) frequencySecHint = clamp(qty * 3600, 3600, 86400);
    }
  }

  const tfHintMatch =
    source.match(/@timeframe\s+(5m|15m|1h|1d)\b/i) ??
    source.match(/\b(5m|15m|1h|1d)\s+(?:dca|sell|buy|candle|candles|bar|bars|timeframe)\b/i);
  if (tfHintMatch) {
    timeframeHint = tfHintMatch[1]!.toLowerCase() as PineTimeframeHint;
  } else {
    const secMatch = code.match(/\brequest\.security\s*\([^,]+,\s*["'](5|15|60|D|1D)["']/i);
    if (secMatch) {
      const raw = secMatch[1]!.toUpperCase();
      if (raw === "5") timeframeHint = "5m";
      else if (raw === "15") timeframeHint = "15m";
      else if (raw === "60") timeframeHint = "1h";
      else if (raw === "D" || raw === "1D") timeframeHint = "1d";
    }
  }

  // Order size hint from strategy(..., default_qty_type=strategy.cash, default_qty_value=...)
  let orderUsdHint: number | null = null;
  const qtyTypeCash = /\bdefault_qty_type\s*=\s*strategy\.cash\b/.test(code);
  const qtyValMatch = code.match(/\bdefault_qty_value\s*=\s*(\d+(?:\.\d+)?)/);
  if (qtyValMatch) {
    const val = Number(qtyValMatch[1]);
    if (Number.isFinite(val) && val >= 0.5 && val <= 250 && (qtyTypeCash || val <= 100)) {
      orderUsdHint = Math.round(val * 2) / 2; // snap to $0.50 step
    }
  }

  // Max drawdown hint from strategy.risk.max_drawdown(value, strategy.percent_of_equity)
  let maxDrawdownPctHint: number | null = null;
  const ddMatch = code.match(/\bstrategy\.risk\.max_drawdown\s*\(\s*(\d+(?:\.\d+)?)/);
  if (ddMatch) {
    const val = Number(ddMatch[1]);
    if (Number.isFinite(val) && val >= 2 && val <= 25) {
      maxDrawdownPctHint = Math.round(val);
    }
  }

  return {
    tradeDirection,
    hasBuySignals,
    hasSellSignals,
    timeframeHint,
    frequencySecHint,
    orderUsdHint,
    maxDrawdownPctHint,
  };
}

/**
 * Detects non-blocking mismatches between a Pine script's embedded hints and the
 * user's active terminal levers, so the UI can clarify that the Terminal / Policy PDA wins.
 */
export function detectPineLeverConflicts(
  hints: PineLeverHints,
  active: {
    tradeDirection: PineDirectionHint;
    timeframe: PineTimeframeHint;
    frequencySec: number | null;
  }
): PineLeverConflict[] {
  const conflicts: PineLeverConflict[] = [];

  if (active.tradeDirection === "SELL" && hints.hasBuySignals && !hints.hasSellSignals) {
    conflicts.push({
      field: "direction",
      message:
        "Script only contains long/buy entries, while terminal is set to Sell Only — your Sell Only lever takes precedence.",
    });
  } else if (active.tradeDirection === "BUY" && hints.hasSellSignals && !hints.hasBuySignals) {
    conflicts.push({
      field: "direction",
      message:
        "Script only contains short/sell entries, while terminal is set to Buy Only — your Buy Only lever takes precedence.",
    });
  }

  if (
    hints.frequencySecHint !== null &&
    active.frequencySec !== null &&
    hints.frequencySecHint !== active.frequencySec
  ) {
    const fmt = (sec: number) =>
      sec >= 3600 && sec % 3600 === 0
        ? `${sec / 3600}h`
        : sec >= 60 && sec % 60 === 0
        ? `${sec / 60}m`
        : `${sec}s`;
    conflicts.push({
      field: "schedule",
      message: `Script references every ${fmt(hints.frequencySecHint)}, while terminal is set to every ${fmt(active.frequencySec)} — your terminal schedule takes precedence.`,
    });
  }

  return conflicts;
}
