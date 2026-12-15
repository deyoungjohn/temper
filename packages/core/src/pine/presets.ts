import type { PinePreset } from "./types.js";

export const PINE_PRESETS: PinePreset[] = [
  {
    id: "xsodus-supertrend-v6",
    name: "Xsodus Supertrend V3 (Pine v6)",
    description:
      "Production-ready Pine v6 long-only Supertrend with EMA trend filter, ATR stop-loss/take-profit, and bar-close execution (no lookahead).",
    expectedLintStatus: "CLEAN",
    recommendedTimeframe: "1h",
    source: "// SPDX-License-Identifier: MIT\n// \u00a9 xsodus\n\n// =============================================================================\n// Xsodus Supertrend Strategy \u2013 Production-Ready (Long Only) V3\n// =============================================================================\n// Language: Pine Script\u00ae v6\n// =============================================================================\n\n//@version=6\nstrategy(\"Xsodus Supertrend Strategy (Long Only) V3\",\n     overlay        = true,\n     default_qty_type = strategy.percent_of_equity,\n     default_qty_value = 100,\n     initial_capital = 10000,\n     commission_type = strategy.commission.percent,\n     commission_value = 0.1,\n     slippage        = 2,\n     margin_long     = 0,           // v6 default is 100; explicit for clarity\n     margin_short    = 0,           // v6 default is 100\n     calc_on_every_tick = false,      // avoid repainting \u2013 calculate on bar close only\n     process_orders_on_close = false) // orders fill on next bar's open (no lookahead)\n\n// \u2500\u2500\u2500 Date Range \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\nstartDate = input.time(title  = \"Start Date\", defval = timestamp(\"2018-01-01T00:00+07:00\"), group = \"Date Range\")\nendDate   = input.time(title  = \"End Date\",   defval = timestamp(\"9999-12-31T00:00+07:00\"), group = \"Date Range\")\ninDateRange = time >= startDate and time <= endDate\n\n// \u2500\u2500\u2500 Supertrend Settings \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\nstLength = input.int(  title = \"Supertrend Length\",     defval = 12,  minval = 1,               group = \"Supertrend\")\nstFactor = input.float(title = \"Supertrend Multiplier\", defval = 2.0, minval = 0.1, step = 0.1, group = \"Supertrend\")\n\n// \u2500\u2500\u2500 Trend Filter \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\nuseEmaFilter  = input.bool( title = \"Enable EMA Filter\",  defval = false,                           group = \"Trend Filter\")\nemaLength     = input.int(  title = \"EMA Length\",          defval = 200, minval = 1,                 group = \"Trend Filter\")\n\n// \u2500\u2500\u2500 Stop-Loss Settings \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\nslType = input.string(title = \"Stop-Loss Type\", defval = \"Percentage\",\n     options = [\"None\", \"Percentage\", \"ATR\"], group = \"Risk Management\")\nslPercent   = input.float(title = \"SL Percentage (%)\",    defval = 5.0,  minval = 0.1, step = 0.5, group = \"Risk Management\")\nslAtrMult   = input.float(title = \"SL ATR Multiplier\",    defval = 2.0,  minval = 0.1, step = 0.1, group = \"Risk Management\")\nslAtrLength = input.int(  title = \"SL ATR Length\",         defval = 14,   minval = 1,               group = \"Risk Management\")\n\n// \u2500\u2500\u2500 Take-Profit Settings \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\nuseTakeProfit = input.bool( title = \"Enable Take Profit\",  defval = true,                            group = \"Risk Management\")\nrrRatio       = input.float(title = \"Risk/Reward Ratio\",   defval = 2.0,  minval = 0.5, step = 0.5, group = \"Risk Management\")\n\n// \u2500\u2500\u2500 Trailing Stop \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\nuseTrailing      = input.bool( title = \"Enable Trailing Stop\",        defval = false,                           group = \"Trailing Stop\")\ntrailPercent     = input.float(title = \"Trailing Stop Offset (%)\",    defval = 2.0,  minval = 0.1, step = 0.5, group = \"Trailing Stop\")\ntrailActivation  = input.float(title = \"Trailing Activation Profit (%)\", defval = 1.0, minval = 0.0, step = 0.5, group = \"Trailing Stop\")\n\n// =============================================================================\n// Indicator Calculations\n// =============================================================================\n\n// Supertrend\n[superTrend, stDirection] = ta.supertrend(stFactor, stLength)\n\n// Detect the actual FLIP\nbullishFlip = stDirection == -1 and stDirection[1] == 1   // bearish \u2192 bullish\nbearishFlip = stDirection ==  1 and stDirection[1] == -1  // bullish \u2192 bearish\n\n// EMA trend filter\nema = ta.ema(close, emaLength)\nemaFilterOk = useEmaFilter ? close > ema : true\n\n// ATR for ATR-based stop-loss\natrValue = ta.atr(slAtrLength)\n\n// =============================================================================\n// Entry / Exit Logic\n// =============================================================================\n\n// Entry condition\nlongCondition = bullishFlip and emaFilterOk and inDateRange and strategy.position_size == 0\n\n// Exit condition\nexitCondition = bearishFlip and strategy.position_size > 0\n\n// \u2500\u2500\u2500 Calculate SL / TP prices on entry \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\nvar float entryPrice   = na\nvar float stopLossPrice = na\nvar float takeProfitPrice = na\n\nif longCondition\n    entryPrice := close  \n\n    // Stop-loss price\n    if slType == \"Percentage\"\n        stopLossPrice := entryPrice * (1 - slPercent / 100)\n    else if slType == \"ATR\"\n        stopLossPrice := entryPrice - (atrValue * slAtrMult)\n    else\n        stopLossPrice := na\n\n    // Take-profit price\n    if useTakeProfit and not na(stopLossPrice)\n        riskDistance    = entryPrice - stopLossPrice\n        takeProfitPrice := entryPrice + (riskDistance * rrRatio)\n    else\n        takeProfitPrice := na\n\n// \u2500\u2500\u2500 Place Orders \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\nif longCondition\n    strategy.entry(\"Long\", strategy.long)\n\nif strategy.position_size > 0 and slType != \"None\"\n    if useTrailing\n        trailOffset = close * trailPercent / 100\n        trailActivationPrice = strategy.position_avg_price * (1 + trailActivation / 100)\n        strategy.exit(\"SL/TP\", \"Long\",\n             stop         = stopLossPrice,\n             limit      = useTakeProfit ? takeProfitPrice : na,\n             trail_price = trailActivationPrice,\n             trail_offset = trailOffset)\n    else\n        strategy.exit(\"SL/TP\", \"Long\",\n             stop  = stopLossPrice,\n             limit = useTakeProfit ? takeProfitPrice : na)\n\nif exitCondition\n    strategy.close(\"Long\", comment = \"ST Bearish Flip\")\n\n// \u2500\u2500\u2500 Reset state \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\nif strategy.position_size == 0\n    entryPrice      := na\n    stopLossPrice   := na\n    takeProfitPrice := na\n\n// =============================================================================\n// Visuals\n// =============================================================================\n\nstColor = stDirection == -1 ? color.new(#26a69a, 0) : color.new(#ef5350, 0)\nplot(superTrend, \"Supertrend\", color = stColor, linewidth = 2, style = plot.style_linebr)\nplot(useEmaFilter ? ema : na, \"EMA Filter\", color = color.new(color.orange, 30), linewidth = 1)\n\nplot(strategy.position_size > 0 ? stopLossPrice   : na, \"Stop Loss\",   color = color.new(color.red, 0),   linewidth = 1, style = plot.style_linebr)\nplot(strategy.position_size > 0 ? takeProfitPrice  : na, \"Take Profit\", color = color.new(color.green, 0), linewidth = 1, style = plot.style_linebr)\n\nplotshape(longCondition, \"Buy Signal\",  shape.triangleup,   location.belowbar, color.new(#26a69a, 0), size = size.small)\nplotshape(exitCondition, \"Sell Signal\", shape.triangledown, location.abovebar, color.new(#ef5350, 0), size = size.small)\n\nbgcolor(stDirection == -1 ? color.new(#26a69a, 92) : color.new(#ef5350, 95))",
  },
  {
    id: "xsodus-logistic-regression",
    name: "Xsodus Logistic Regression (Guarded)",
    description:
      "Logistic Regression classification strategy with probability thresholds, US session/volume guards, and dynamic exit management.",
    expectedLintStatus: "CLEAN",
    recommendedTimeframe: "1h",
    source: "// SPDX-License-Identifier: MIT\n// \u00a9 capissimo and \u00a9 xsodus\n\n//@version=5\nstrategy('Xsodus Logistic Long Regression Strategy (v.3)', '', true)\n\n// Multi-timeframe Strategy based on Logistic Regression algorithm\n\n// Description: \n\n// This strategy uses a classic machine learning algorithm that came from statistics -\n// Logistic Regression (LR).\n\n// The first and most important thing about logistic regression is that it is not a \n// 'Regression' but a 'Classification' algorithm. The name itself is somewhat misleading. \n// Regression gives a continuous numeric output but most of the time we need the output in \n// classes (i.e. categorical, discrete). For example, we want to classify emails into \u201cspam\u201d or \n// 'not spam',  classify treatment into \u201csuccess\u201d or 'failure', classify statement into \u201cright\u201d \n// or 'wrong', classify election data into 'fraudulent vote' or 'non-fraudulent vote', \n// classify market move into 'long' or 'short' and so on. These are the examples of \n// logistic regression having a binary output (also called dichotomous). \n\n// You can also think of logistic regression as a special case of linear regression when the \n// outcome variable is categorical, where we are using log of odds as dependent variable. \n// In simple words, it predicts the probability of occurrence of an event by fitting data to a \n// logit function.\n\n// Basically, the theory behind Logistic Regression is very similar to the one from Linear \n// Regression, where we seek to draw a best-fitting line over data points, but in Logistic \n// Regression, we don\u2019t directly fit a straight line to our data like in linear regression. \n// Instead, we fit a S shaped curve, called Sigmoid, to our observations, that best \n// SEPARATES data points. Technically speaking, the main goal of building the model is to \n// find the parameters (weights) using gradient descent. \n\n// In this script the LR algorithm is retrained on each new bar trying to classify it \n// into one of the two categories. This is done via the logistic_regression function by\n// updating the weights w in the loop that continues for iterations number of times.\n// In the end the weights are passed through the sigmoid function, yielding a\n// prediction.\n\n// Mind that some assets require to modify the script's input parameters. For instance, \n// when used with BTCUSD and USDJPY, the 'Normalization Lookback' parameter should be set \n// down to 4 (2,...,5..), and optionally the 'Use Price Data for Signal Generation?' \n// parameter should be checked. The defaults were tested with EURUSD.\n\n// Note: TradingViews's playback feature helps to see this strategy in action.\n// Warning: Signals ARE repainting.\n\n// Style tags: Trend Following, Trend Analysis\n// Asset class: Equities, Futures, ETFs, Currencies and Commodities\n// Dataset: FX Minutes/Hours++/Days\n\n//-------------------- Inputs\n\nptype = input.string('Close', 'Price Type', options=['Open', 'High', 'Low', 'Close', 'HL2', 'OC2', 'OHL3', 'HLC3', 'OHLC4'])\nreso = input.timeframe('', 'Resolution')\nlookback = input.int(3, 'Lookback Window Size |2..n| (2)', minval=2)\nnlbk = input.int(2, 'Normalization Lookback |2..240| (120)', minval=2, maxval=240)\nlrate = input.float(0.0009, 'Learning Rate |0.0001..0.01|', minval=0.0001, maxval=0.01, step=0.0001)\niterations = input.int(1000, 'Training Iterations |50..20000|', minval=50)\nftype = input.string('None', 'Filter Signals by', options=['Volatility', 'Volume', 'Both', 'None'])\ncurves = input(false, 'Show Loss & Prediction Curves?')\neasteregg = input(true, 'Optional Calculation?')\nuseprice = input(true, 'Use Price Data for Signal Generation?')\nholding_p = input.int(5, 'Holding Period |1..n|', minval=1)\n\n//-------------------- System Variables\n\nvar BUY = 1\nvar SELL = -1\nvar HOLD = 0\nvar signal = HOLD\nvar hp_counter = 0\n\n//-------------------- Custom Functions\n\ncAqua(g) =>\n    g > 9 ? #0080FFff : g > 8 ? #0080FFe5 : g > 7 ? #0080FFcc : g > 6 ? #0080FFb2 : g > 5 ? #0080FF99 : g > 4 ? #0080FF7f : g > 3 ? #0080FF66 : g > 2 ? #0080FF4c : g > 1 ? #0080FF33 : #00C0FF19\ncPink(g) =>\n    g > 9 ? #FF0080ff : g > 8 ? #FF0080e5 : g > 7 ? #FF0080cc : g > 6 ? #FF0080b2 : g > 5 ? #FF008099 : g > 4 ? #FF00807f : g > 3 ? #FF008066 : g > 2 ? #FF00804c : g > 1 ? #FF008033 : #FF008019\n\nvolumeBreak(thres) =>\n    rsivol = ta.rsi(volume, 14)\n    osc = ta.hma(rsivol, 10)\n    osc > thres\n\nvolatilityBreak(volmin, volmax) =>\n    ta.atr(volmin) > ta.atr(volmax)\n\ndot(v, w, p) =>  // dot product\n    math.sum(v * w, p)\n\nsigmoid(z) =>\n    1.0 / (1.0 + math.exp(-z))\n\nlogistic_regression(X, Y, p, lr, iterations) =>\n    w = 0.0\n    loss = 0.0\n    for i = 1 to iterations by 1\n        hypothesis = sigmoid(dot(X, 0.0, p))  //-- prediction\n        loss := -1.0 / p * dot(dot(Y, math.log(hypothesis) + 1.0 - Y, p), math.log(1.0 - hypothesis), p)\n        gradient = 1.0 / p * dot(X, hypothesis - Y, p)\n        w -= lr * gradient  //-- update weights\n        w\n\n    [loss, sigmoid(dot(X, w, p))]  //-- current loss & prediction\n\nminimax(ds, p, min, max) =>  // normalize to price\n    hi = ta.highest(ds, p)\n    lo = ta.lowest(ds, p)\n    (max - min) * (ds - lo) / (hi - lo) + min\n\n//-------------------- Logic\n\nds = ptype == 'Open' ? open : ptype == 'High' ? high : ptype == 'Low' ? low : ptype == 'Close' ? close : ptype == 'HL2' ? (high + low) / 2 : ptype == 'OC2' ? (open + close) / 2 : ptype == 'OHL3' ? (open + high + low) / 3 : ptype == 'HLC3' ? (high + low + close) / 3 : (open + high + low + close) / 4\n\nbase_ds = request.security('', reso, ds[barstate.ishistory ? 0 : 1])\nsynth_ds = math.log(math.abs(math.pow(base_ds, 2) - 1) + .5)  //-- generate a synthetic dataset\n\nbase = easteregg ? time : base_ds  //-- standard and optional calculation\nsynth = easteregg ? base_ds : synth_ds\n\n[loss, prediction] = logistic_regression(base, synth, lookback, lrate, iterations)\nscaled_loss = minimax(loss, nlbk, ta.lowest(base_ds, nlbk), ta.highest(base_ds, nlbk))\nscaled_prediction = minimax(prediction, nlbk, ta.lowest(base_ds, nlbk), ta.highest(base_ds, nlbk))\n\nfilter = ftype == 'Volatility' ? volatilityBreak(1, 10) : ftype == 'Volume' ? volumeBreak(49) : ftype == 'Both' ? volatilityBreak(1, 10) and volumeBreak(49) : true\n\nsignal := useprice ? base_ds < scaled_loss and filter ? SELL : base_ds > scaled_loss and filter ? BUY : nz(signal[1]) : ta.crossunder(scaled_loss, scaled_prediction) and filter ? SELL : ta.crossover(scaled_loss, scaled_prediction) and filter ? BUY : nz(signal[1])\n\nchanged = ta.change(signal)\n\nhp_counter := changed ? 0 : hp_counter + 1\n\nstartLongTrade = changed and signal == BUY\nstartShortTrade = changed and signal == SELL\nendLongTrade = signal == BUY and hp_counter == holding_p and not changed or changed and signal == SELL\nendShortTrade = signal == SELL and hp_counter == holding_p and not changed or changed and signal == BUY\n\n//-------------------- Rendering\n\nplot(curves ? scaled_loss : na, '', color.new(color.blue, 0), 3)\nplot(curves ? scaled_prediction : na, '', color.new(color.lime, 0), 3)\n\n//plotshape(startLongTrade  ? low  : na, 'Buy',  shape.labelup,   location.belowbar, cAqua(10), size=size.small)\n//plotshape(startShortTrade ? high : na, 'Sell', shape.labeldown, location.abovebar, cPink(10), size=size.small)\n//plot(endLongTrade         ? high : na, 'StopBuy',  cAqua(6), 2, plot.style_cross)\n//plot(endShortTrade        ? low  : na, 'StopSell', cPink(6), 2, plot.style_cross)\nvol_floor = ta.sma(volume, 20) * 0.35\nin_us_session = dayofweek(time, \"UTC\") != dayofweek.saturday and dayofweek(time, \"UTC\") != dayofweek.sunday and (timeframe.isdaily or (hour(time, \"UTC\") >= 14 and hour(time, \"UTC\") < 21))\nif strategy.position_size == 0 and in_us_session and volume > vol_floor\n    strategy.entry('Long', strategy.long, when=startLongTrade)\n\nif strategy.position_size > 0\n    strategy.close('Long', when=endLongTrade)\n\n//-------------------- Alerting\n\n//alertcondition(startLongTrade,  'Buy',  'Go long!')\n//alertcondition(startShortTrade, 'Sell', 'Go short!') \n//alertcondition(startLongTrade or startShortTrade, 'Alert', 'Deal Time!') //-- general alert\n\n//-------------------- Backtesting (TODO)\n\n//lot_size = input.float(0.01, 'Lot Size', options=[0.01, 0.1, 0.2, 0.3, 0.5, 1, 2, 3, 5, 10, 20, 30, 50, 100, 1000])\n//\n//ohl3 = (open + high + low) / 3\n//\n//var float start_long_trade = 0.\n//var float long_trades = 0.\n//var float start_short_trade = 0.\n//var float short_trades = 0.\n//var int wins = 0\n//var int trade_count = 0\n//\n//if startLongTrade\n//    start_long_trade := ohl3\n//    start_long_trade\n//if endLongTrade\n//    trade_count := 1\n//    ldiff = ohl3 - start_long_trade\n//    wins := ldiff > 0 ? 1 : 0\n//    long_trades := ldiff * lot_size\n//    long_trades\n//if startShortTrade\n//    start_short_trade := ohl3\n//    start_short_trade\n//if endShortTrade\n//    trade_count := 1\n//    sdiff = start_short_trade - ohl3\n//    wins := sdiff > 0 ? 1 : 0\n//    short_trades := sdiff * lot_size\n//    short_trades\n//\n//cumreturn = ta.cum(long_trades) + ta.cum(short_trades)  //-- cumulative return \n//totaltrades = ta.cum(trade_count)\n//totalwins = ta.cum(wins)\n//totallosses = totaltrades - totalwins == 0 ? 1 : totaltrades - totalwins\n\n//-------------------- Information\n\n//show_info = input(true, 'Show Info?')\n//\n//var label lbl = na\n//\n//tbase = (time - time[1]) / 1000\n//tcurr = (timenow - time_close[1]) / 1000\n//\n//info = 'CR=' + str.tostring(cumreturn, '#.#') + '\\nTrades: ' + str.tostring(totaltrades, '#') + '\\nWin/Loss: ' + str.tostring(totalwins / totallosses, '#.##') + '\\nWinrate: ' + str.tostring(totalwins / totaltrades, '#.#%') + '\\nBar Time: ' + str.tostring(tcurr / tbase, '#.#%')\n//\n//if show_info and barstate.islast\n//    lbl := label.new(bar_index, close, info, xloc.bar_index, yloc.price, color.new(color.blue, 100), label.style_label_left, color.black, size.small, text.align_left)\n//    label.delete(lbl[1])\n//\n\n",
  },
  {
    id: "us-session-ema-rsi-momentum",
    name: "US Session EMA-RSI Momentum",
    description:
      "Two-way spot momentum strategy (9/21 EMA + 14 RSI + ATR trailing stop) restricted to active US regular market hours (14:00–21:00 UTC Mon–Fri) with CLMM volume floor.",
    expectedLintStatus: "CLEAN",
    recommendedTimeframe: "1h",
    source: "//@version=5\nstrategy(\"US Session EMA-RSI Equity Momentum\", overlay=true, initial_capital=10000, default_qty_type=strategy.percent_of_equity, default_qty_value=10)\n\n// Parameters\nfastLen = input.int(9, \"Fast EMA\", minval=2)\nslowLen = input.int(21, \"Slow EMA\", minval=5)\nrsiLen  = input.int(14, \"RSI Length\", minval=2)\natrLen  = input.int(14, \"ATR Length\", minval=2)\natrStop = input.float(2.0, \"ATR Stop Multiplier\", step=0.25)\n\n// Indicators\nfastEma = ta.ema(close, fastLen)\nslowEma = ta.ema(close, slowLen)\nrsiVal  = ta.rsi(close, rsiLen)\natrVal  = ta.atr(atrLen)\n\n// US regular market hours (14:00-21:00 UTC Mon-Fri) + CLMM volume floor\nvol_floor = ta.sma(volume, 20) * 0.35\nin_us_session = dayofweek(time, \"UTC\") != dayofweek.saturday and dayofweek(time, \"UTC\") != dayofweek.sunday and (timeframe.isdaily or (hour(time, \"UTC\") >= 14 and hour(time, \"UTC\") < 21))\n\n// Two-way spot lifecycle (BUY on momentum breakout, SELL on trend loss or ATR trailing stop)\nlongEntry = ta.crossover(fastEma, slowEma) and rsiVal > 50 and rsiVal < 75\nlongExit  = ta.crossunder(fastEma, slowEma) or rsiVal > 78 or (strategy.position_size > 0 and close < strategy.position_avg_price - atrVal * atrStop)\n\nif barstate.isconfirmed and in_us_session and volume >= vol_floor and longEntry\n    strategy.entry(\"Long\", strategy.long)\n\nif barstate.isconfirmed and strategy.position_size > 0 and longExit\n    strategy.close(\"Long\")\n\nplot(fastEma, \"Fast EMA\", color=color.new(color.aqua, 0))\nplot(slowEma, \"Slow EMA\", color=color.new(color.orange, 0))\n",
  },
  {
    id: "micro-live-rsi5-reversion",
    name: "Micro Live RSI-5 Mean Reversion",
    description:
      "Short-horizon 5m/15m RSI-5 + 8 EMA mean-reversion preset gated to US market hours and CLMM volume floor for live micro-order execution.",
    expectedLintStatus: "CLEAN",
    recommendedTimeframe: "5m",
    source: "//@version=5\nstrategy(\"Micro Live RSI-5 Mean Reversion (5m/15m)\", overlay=true, initial_capital=1000, default_qty_type=strategy.percent_of_equity, default_qty_value=10)\n\n// Short-horizon equity mean reversion for verifying live micro-order ($0.50-$5) BUY/SELL execution\nemaLen    = input.int(8, \"Signal EMA\", minval=2)\nrsiLen    = input.int(5, \"Fast RSI\", minval=2)\nbuyRsi    = input.float(42.0, \"Oversold Entry RSI\")\nsellRsi   = input.float(58.0, \"Reversion Exit RSI\")\n\nemaFast = ta.ema(close, emaLen)\nrsiFast = ta.rsi(close, rsiLen)\n\n// US regular market hours + CLMM volume floor (prevents weekend/thin-book fills)\nvol_floor = ta.sma(volume, 20) * 0.35\nin_us_session = dayofweek(time, \"UTC\") != dayofweek.saturday and dayofweek(time, \"UTC\") != dayofweek.sunday and (timeframe.isdaily or (hour(time, \"UTC\") >= 14 and hour(time, \"UTC\") < 21))\n\nenterLong = rsiFast < buyRsi or ta.crossover(close, emaFast)\nexitLong  = rsiFast > sellRsi or ta.crossunder(close, emaFast)\n\nif barstate.isconfirmed and in_us_session and volume >= vol_floor and enterLong and strategy.position_size == 0\n    strategy.entry(\"MicroLong\", strategy.long)\n\nif barstate.isconfirmed and strategy.position_size > 0 and exitLong\n    strategy.close(\"MicroLong\")\n\nplot(emaFast, \"EMA 8\", color=color.new(color.lime, 0))\n",
  },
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
