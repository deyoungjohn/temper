import type { PinePreset } from "./types.js";

export const PINE_PRESETS: PinePreset[] = [
  {
    id: "nasdaq-ema-naive",
    name: "Nasdaq EMA Cross (Naive 24/7)",
    description:
      "Classic 5/12 EMA crossover with no US market hours or volume floor filter — demonstrates off-hours and weekend AMM slippage exposure on xStocks.",
    expectedLintStatus: "CLEAN",
    source: `//@version=5
strategy("Nasdaq EMA Cross (Naive 24/7)", overlay=true, initial_capital=10000, default_qty_type=strategy.percent_of_equity, default_qty_value=50)
fastLen = input.int(5, "Fast EMA")
slowLen = input.int(12, "Slow EMA")
fast = ta.ema(close, fastLen)
slow = ta.ema(close, slowLen)
plot(fast, "Fast EMA", color=color.new(#38bdf8, 0))
plot(slow, "Slow EMA", color=color.new(#f59e0b, 0))
if ta.crossover(fast, slow)
    strategy.entry("Long", strategy.long)
if ta.crossunder(fast, slow)
    strategy.close("Long")
`,
  },
  {
    id: "us-session-guarded",
    name: "US Session + Volume Guarded EMA",
    description:
      "Hardened EMA strategy restricted to active weekday US market hours (14:00–21:00 UTC Mon–Fri, or weekday daily bars) with a rolling volume floor and stop-loss exit.",
    expectedLintStatus: "CLEAN",
    source: `//@version=5
strategy("US Session + Volume Guarded EMA", overlay=true, initial_capital=10000, default_qty_type=strategy.percent_of_equity, default_qty_value=50)
fast = ta.ema(close, 5)
slow = ta.ema(close, 12)
volFloor = ta.sma(volume, 20) * 0.35
utcHour = hour(time, "UTC")
isWeekday = dayofweek(time, "UTC") != dayofweek.saturday and dayofweek(time, "UTC") != dayofweek.sunday
inUsSession = isWeekday and (timeframe.isdaily or (utcHour >= 14 and utcHour < 21))
plot(fast, "Fast EMA", color=color.new(#10b981, 0))
plot(slow, "Slow EMA", color=color.new(#a855f7, 0))
if fast > slow and strategy.position_size == 0 and inUsSession and volume > volFloor
    strategy.entry("Long", strategy.long)
    strategy.exit("Stop", from_entry="Long", stop=close * 0.96)
if ta.crossunder(fast, slow)
    strategy.close("Long")
`,
  },
  {
    id: "nvdax-5m-dca-test",
    name: "NVDAx 5m DCA (Live Test)",
    description:
      "Fast 5-minute continuous accumulation preset for live onchain firewall testing — enters on every 5m bar close with a 6% protective stop and 6% take-profit.",
    expectedLintStatus: "CLEAN",
    recommendedTimeframe: "5m",
    source: `//@version=5
strategy("NVDAx 5m DCA (Live Test)", overlay=true, initial_capital=1000, default_qty_type=strategy.percent_of_equity, default_qty_value=25)
refMa = ta.ema(close, 5)
plot(refMa, "5 EMA Reference", color=color.new(#2962ff, 0))
if close > 0 and strategy.position_size == 0
    strategy.entry("DCA_5m", strategy.long)
    strategy.exit("DCA_5m_Exit", from_entry="DCA_5m", stop=close * 0.94, limit=close * 1.06)
`,
  },
  {
    id: "nvdax-5m-sell-test",
    name: "NVDAx 5m Sell (Live Test)",
    description:
      "Fast 5-minute unwind preset for live onchain firewall testing — sells tokenized NVDAx back to SOL or USDC on every 5m interval with a 6% stop and 6% limit guard.",
    expectedLintStatus: "CLEAN",
    recommendedTimeframe: "5m",
    source: `//@version=5
strategy("NVDAx 5m Sell (Live Test)", overlay=true, initial_capital=1000, default_qty_type=strategy.percent_of_equity, default_qty_value=25)
refMa = ta.ema(close, 5)
plot(refMa, "5 EMA Reference", color=color.new(#2962ff, 0))
if close > 0 and strategy.position_size == 0
    strategy.entry("Sell_5m", strategy.short)
    strategy.exit("Sell_5m_Exit", from_entry="Sell_5m", stop=close * 1.06, limit=close * 0.94)
`,
  },
  {
    id: "nvdax-hourly-dca",
    name: "NVDAx Hourly DCA (US Market Hours)",
    description:
      "Automated hourly accumulation of tokenized NVDA during liquid US market hours (14:00–21:00 UTC Mon–Fri) with volume floor and 6% protective stop.",
    expectedLintStatus: "CLEAN",
    source: `//@version=5
strategy("NVDAx Hourly DCA (US Hours)", overlay=true, initial_capital=1000, default_qty_type=strategy.percent_of_equity, default_qty_value=25)
basisMa = ta.ema(close, 20)
volFloor = ta.sma(volume, 20) * 0.25
utcHour = hour(time, "UTC")
isWeekday = dayofweek(time, "UTC") != dayofweek.saturday and dayofweek(time, "UTC") != dayofweek.sunday
inUsSession = isWeekday and (timeframe.isdaily or (utcHour >= 14 and utcHour < 21))
plot(basisMa, "20 EMA Reference", color=color.new(#2962ff, 0))
if inUsSession and volume > volFloor and close <= basisMa * 1.03 and strategy.position_size == 0
    strategy.entry("DCA_Long", strategy.long)
    strategy.exit("DCA_Stop", from_entry="DCA_Long", stop=close * 0.94, limit=close * 1.08)
`,
  },
  {
    id: "lookahead-trap",
    name: "Flawed Lookahead Trap (Blocked)",
    description:
      "Demonstrates Static Risk Linter catching lookahead bias, repainting security calls, tick-level recalculation, and unbounded risk.",
    expectedLintStatus: "BLOCKED",
    source: `//@version=5
strategy("Flawed Lookahead Trap", overlay=true, calc_on_every_tick=true)
dailyClose = request.security(syminfo.tickerid, "D", close, lookahead=barmerge.lookahead_on)
fast = ta.ema(close, 5)
plot(fast, "Fast EMA", color=color.new(#ef4444, 0))
if close > dailyClose and ta.crossover(fast, ta.ema(close, 12))
    strategy.entry("Long", strategy.long)
`,
  },
];

export function getPinePresetById(id: string): PinePreset | undefined {
  return PINE_PRESETS.find((p) => p.id === id);
}
