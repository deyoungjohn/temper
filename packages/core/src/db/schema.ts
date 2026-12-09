import {
  pgTable,
  text,
  integer,
  doublePrecision,
  boolean,
  timestamp,
  jsonb,
  uuid,
} from "drizzle-orm/pg-core";

export const strategies = pgTable("strategies", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: text("name").notNull(),
  pineSource: text("pine_source").notNull(),
  scriptSha256: text("script_sha256").notNull(),
  poolAddress: text("pool_address").notNull(),
  timeframe: text("timeframe").notNull().default("1h"),
  lintErrors: integer("lint_errors").notNull().default(0),
  lintWarnings: integer("lint_warnings").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const gatePasses = pgTable("gate_passes", {
  id: text("id").primaryKey(),
  strategyId: uuid("strategy_id").references(() => strategies.id, { onDelete: "cascade" }),
  scriptSha256: text("script_sha256").notNull(),
  poolAddress: text("pool_address").notNull(),
  thresholdsFingerprint: text("thresholds_fingerprint").notNull(),
  candleWindowHash: text("candle_window_hash").notNull(),
  passed: boolean("passed").notNull(),
  scorecard: jsonb("scorecard").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const passports = pgTable("passports", {
  id: text("id").primaryKey(),
  strategyId: uuid("strategy_id").references(() => strategies.id, { onDelete: "cascade" }),
  gatePassId: text("gate_pass_id").references(() => gatePasses.id, { onDelete: "set null" }),
  scriptSha256: text("script_sha256").notNull(),
  poolAddress: text("pool_address").notNull(),
  ticker: text("ticker").notNull(),
  candleWindowHash: text("candle_window_hash").notNull(),
  thresholdsFingerprint: text("thresholds_fingerprint").notNull(),
  summaryMetrics: jsonb("summary_metrics").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const trades = pgTable("trades", {
  id: uuid("id").defaultRandom().primaryKey(),
  passportId: text("passport_id").references(() => passports.id, { onDelete: "set null" }),
  gatePassId: text("gate_pass_id").notNull(),
  poolAddress: text("pool_address").notNull(),
  side: text("side").notNull(),
  mode: text("mode").notNull(), // AUTO | ASK | BLINK
  notionalUsd: doublePrecision("notional_usd").notNull(),
  signalPx: doublePrecision("signal_px").notNull(),
  simPx: doublePrecision("sim_px").notNull(),
  jupPx: doublePrecision("jup_px").notNull(),
  dragBps: doublePrecision("drag_bps").notNull(),
  basisBps: doublePrecision("basis_bps").notNull(),
  txSignature: text("tx_signature").notNull(),
  memoJson: jsonb("memo_json").notNull(),
  executedAt: timestamp("executed_at", { withTimezone: true }).defaultNow().notNull(),
});

export const blockedTrades = pgTable("blocked_trades", {
  id: uuid("id").defaultRandom().primaryKey(),
  strategyId: uuid("strategy_id").references(() => strategies.id, { onDelete: "set null" }),
  poolAddress: text("pool_address").notNull(),
  side: text("side").notNull(),
  reasonCode: text("reason_code").notNull(),
  reasonDetail: text("reason_detail").notNull(),
  basisBps: doublePrecision("basis_bps"),
  estimatedSlippageBps: doublePrecision("estimated_slippage_bps"),
  poolLiquidityUsd: doublePrecision("pool_liquidity_usd"),
  blockedAt: timestamp("blocked_at", { withTimezone: true }).defaultNow().notNull(),
});

export const shadowCalibrations = pgTable("shadow_calibrations", {
  id: uuid("id").defaultRandom().primaryKey(),
  tradeId: uuid("trade_id").references(() => trades.id, { onDelete: "cascade" }),
  poolAddress: text("pool_address").notNull(),
  avgPriceDiffBps: doublePrecision("avg_price_diff_bps").notNull(),
  executedQtyDiff: doublePrecision("executed_qty_diff").notNull(),
  statusMatch: boolean("status_match").notNull(),
  calibrationHint: text("calibration_hint").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const fixtures = pgTable("fixtures", {
  id: text("id").primaryKey(),
  poolAddress: text("pool_address").notNull(),
  timeframe: text("timeframe").notNull(),
  candleWindowHash: text("candle_window_hash").notNull(),
  payload: jsonb("payload").notNull(),
  capturedAt: timestamp("captured_at", { withTimezone: true }).defaultNow().notNull(),
});
