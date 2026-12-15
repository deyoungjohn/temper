/**
 * Human-readable UI formatters so internal code constants, enum keys,
 * excessive decimals (>2 dp), and raw runtime exceptions never leak into
 * rendered interface text.
 */

const FIREWALL_REASON_LABELS: Record<string, string> = {
  GATE_PASS_MISSING: "Active Gate Pass required",
  GATE_PASS_EXPIRED: "Gate Pass expired",
  GATE_PASS_SCRIPT_MISMATCH: "Strategy edited since Gate Pass",
  GATE_PASS_POOL_MISMATCH: "Pool does not match Gate Pass",
  GATE_PASS_THRESHOLDS_MISMATCH: "Gate thresholds changed",
  MINT_NOT_ALLOWLISTED: "Token is not an allowlisted equity",
  BASIS_SPREAD_BREACH: "Basis spread exceeded cap",
  LIQUIDITY_FLOOR_BREACH: "Pool liquidity below floor",
  NOTIONAL_CAP_EXCEEDED: "Order exceeds notional cap",
  KILL_SWITCH_TRIGGERED: "Daily loss kill-switch active",
  SLIPPAGE_CAP_EXCEEDED: "Slippage exceeds cap",
  LOOKAHEAD_ERROR: "Lookahead bias detected",
};

const LINT_CODE_LABELS: Record<string, string> = {
  LOOKAHEAD_BIAS: "Lookahead bias",
  REPAINTING_SECURITY: "Repainting security call",
  INTRABAR_MISMATCH: "Intrabar price mismatch",
  UNBOUNDED_RISK: "Missing stop-loss guard",
};

const REGIME_LABELS: Record<string, string> = {
  US_MARKET_HOURS: "US Market Hours",
  EXTENDED_HOURS: "Extended Hours",
  WEEKEND_CLOSED: "Weekend Closed",
};

export function formatFirewallReason(code: string | null | undefined): string {
  if (!code) return "Blocked by Risk Firewall";
  return (
    FIREWALL_REASON_LABELS[code] ??
    code
      .toLowerCase()
      .split("_")
      .map((w) => (w ? w[0]!.toUpperCase() + w.slice(1) : ""))
      .join(" ")
  );
}

export function formatLintCode(code: string): string {
  return (
    LINT_CODE_LABELS[code] ??
    code
      .toLowerCase()
      .split("_")
      .map((w) => (w ? w[0]!.toUpperCase() + w.slice(1) : ""))
      .join(" ")
  );
}

export function formatMarketRegime(regime: string): string {
  return REGIME_LABELS[regime] ?? regime;
}

export function formatGateStatus(status: string | null | undefined): string {
  return status === "PASS" ? "Gate Pass" : "Gate Failed";
}

/**
 * Formats any numeric value for human display with strictly <= 2 decimal places.
 * Backend/API calculations continue to use full floating-point precision.
 */
export function formatUiNumber(value: number, maxDecimals = 2): string {
  if (!Number.isFinite(value)) return "0";
  const dp = Math.min(2, Math.max(0, maxDecimals));
  return value.toLocaleString("en-US", {
    maximumFractionDigits: dp,
    minimumFractionDigits: Number.isInteger(value) ? 0 : Math.min(dp, 2),
  });
}

export function formatUiUsd(value: number): string {
  if (!Number.isFinite(value)) return "$0.00";
  const abs = Math.abs(value);
  const sign = value < 0 ? "-" : "";
  return `${sign}$${abs.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatCriterionValue(value: number, unit: string): string {
  if (unit === "USD") {
    return formatUiUsd(value);
  }
  const formatted = formatUiNumber(value, 2);
  if (unit === "%") return `${formatted}%`;
  return unit ? `${formatted} ${unit}` : formatted;
}

export function formatCriterionLimit(operator: string, threshold: number, unit: string): string {
  if (unit === "USD") {
    const formatted = threshold.toLocaleString("en-US", {
      maximumFractionDigits: 2,
    });
    return `${operator} $${formatted}`;
  }
  const formatted = formatUiNumber(threshold, 2);
  if (unit === "%") return `${operator} ${formatted}%`;
  return `${operator} ${formatted}`;
}


const HUMAN_DATETIME_FMT = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
  timeZone: "UTC",
  timeZoneName: "short",
});

export function formatHumanDateTime(input: string | number | Date | null | undefined): string {
  if (input === null || input === undefined) return "—";
  const d = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(d.getTime())) return String(input);
  return HUMAN_DATETIME_FMT.format(d);
}

export function toFriendlyUiError(fallback: string): string {
  return fallback;
}

/**
 * Format asset quantities consistently across the UI:
 * - USDC: 2 decimal places
 * - SOL / WSOL & all tokenized equities: 4 decimal places
 */
export function formatTokenAmount(amount: number, symbol: string): string {
  const upper = symbol.trim().toUpperCase();
  const decimals = upper === "USDC" ? 2 : 4;
  return `${amount.toFixed(decimals)} ${symbol}`;
}
