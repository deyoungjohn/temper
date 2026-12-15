import type { DocPage } from "./types";

export const CONCEPTS_PAGES: DocPage[] = [
  {
    slug: "tokenized-equities",
    group: "Concepts",
    title: "Tokenized Equities & Market Regimes",
    subtitle:
      "Why 24/7 Solana AMM pools behave fundamentally differently from Nasdaq/NYSE orderbooks — and how Temper classifies every candle into US Market Hours, Extended Hours, or Weekend Closed.",
    sections: [
      {
        id: "the-24-7-trap",
        heading: "The 24/7 AMM trap for stock strategies",
        blocks: [
          {
            type: "p",
            text: "Traditional TradingView stock strategies are backtested on Nasdaq or NYSE data feeds that only print bars between 09:30 and 16:00 Eastern Time Monday through Friday. When those exact same Pine Scripts are pointed at 24/7 Solana tokenized equity pools (such as NVDAx/USDC or TSLAx/USDC on Raydium CLMM), they keep firing signals at 3:00 AM Sunday when institutional market makers widen or withdraw concentrated liquidity.",
          },
          {
            type: "p",
            text: "During closed US market hours, two compounding failures occur: (1) active CLMM depth around spot thins sharply, inflating slippage drag from ~12–18 bps to 90–160+ bps; and (2) without a live TradFi arbitrage anchor, the onchain pool price drifts away from the Friday close, creating cross-venue basis dislocations that snap back violently at Monday's open.",
          },
        ],
      },
      {
        id: "regime-classification",
        heading: "Deterministic market regime classification",
        blocks: [
          {
            type: "p",
            text: "Temper classifies every OHLCV candle (packages/core/src/market-data/basis.ts) into one of three deterministic market regimes based on UTC timestamp:",
          },
          {
            type: "table",
            headers: ["Regime", "Window (UTC)", "Liquidity & Risk Behavior"],
            rows: [
              ["US_MARKET_HOURS", "Mon–Fri, 14:00–21:00 UTC (or weekday daily bars)", "Deepest CLMM tick concentration, tightest cross-venue arbitrage, baseline slippage"],
              ["EXTENDED_HOURS", "Mon–Fri, 00:00–14:00 & 21:00–24:00 UTC", "Thinner pre-market / after-hours books, elevated bar-to-bar gap dislocation"],
              ["WEEKEND_CLOSED", "Saturday 00:00 – Sunday 23:59 UTC", "TradFi markets closed; highest slippage drag and unanchored basis drift"],
            ],
          },
          {
            type: "callout",
            tone: "info",
            title: "Daily (1d) candle handling",
            text: "Because daily CoinGecko OHLCV bars carry a 00:00:00 UTC timestamp, naive hour-based classification would mislabel weekday daily bars as EXTENDED_HOURS. Temper's classifyMarketRegime(timestampSec, timeframe) explicitly classifies Monday–Friday 1d bars as US_MARKET_HOURS while still flagging Saturday/Sunday bars as WEEKEND_CLOSED.",
          },
        ],
      },
    ],
  },
  {
    slug: "basis-and-clmm",
    group: "Concepts",
    title: "Cross-Venue Basis & CLMM Depth",
    subtitle:
      "How Temper measures live Solana-vs-Global equity basis spreads using Pyth Hermes + CoinGecko and models non-linear Raydium/Orca/Meteora CLMM slippage via 5-tier live Jupiter Swap V1 quotes.",
    sections: [
      {
        id: "basis-spread",
        heading: "Cross-venue basis spread calculation",
        blocks: [
          {
            type: "p",
            text: "Basis spread measures the percentage divergence (in basis points, where 100 bps = 1.00%) between the live Solana DEX pool price and the global equity reference price:",
          },
          {
            type: "code",
            lang: "text",
            code: `basis_bps = ((solana_pool_price_usd - global_ref_price_usd) / global_ref_price_usd) * 10_000`,
          },
          {
            type: "list",
            items: [
              {
                lead: "Primary Global Reference (Pyth Hermes):",
                text: "For mapped US equities (NVDA, TSLA, SPY, QQQ, AAPL, AMZN, MSFT, META, GOOGL, CRCL, etc.), MarketDataClient.getBasisSnapshot() queries Pyth Hermes v2 US Equity price feeds (Equity.US.<SYMBOL>/USD) with a sanity ratio guard (0.5x–2.0x) to prevent bad ticks.",
              },
              {
                lead: "Fallback Global Reference (CoinGecko):",
                text: "For unmapped tickers or private PreStocks, Temper falls back to CoinGecko's cross-venue aggregated Solana token price by verified mint address, cached for 15 seconds server-side.",
              },
              {
                lead: "Firewall Enforcement (±75 bps default):",
                text: "Both the offchain Risk Firewall and the onchain Anchor program reject swaps when |basis_bps| exceeds the configured cap (configurable from 10 to 500 bps per Policy PDA).",
              },
            ],
          },
        ],
      },
      {
        id: "clmm-depth",
        heading: "CLMM Depth Ladder & Auto-TWAP Sizer",
        blocks: [
          {
            type: "p",
            text: "Unlike constant-product AMMs (x * y = k), Concentrated Liquidity Market Makers (Raydium CLMM, Orca Whirlpools, Meteora DLMM) concentrate liquidity in narrow price ticks. Crossing a tick boundary causes price impact to jump non-linearly.",
          },
          {
            type: "callout",
            tone: "warn",
            title: "Why Temper uses Jupiter Quote Ladders instead of /liquidity_events",
            text: "CoinGecko's /onchain/networks/solana/pools/{pool}/liquidity_events endpoint returns HTTP 400 on Raydium CLMM and Orca pools (FRICTION_LOG FL-001). Temper instead queries 5 parallel live Jupiter Swap V1 quotes ($100, $1,000, $5,000, $25,000, $50,000) against the actual equity mint, returning exact live priceImpactPct and effective fill prices.",
          },
          {
            type: "p",
            text: "Given the 5-tier ladder and a user's target order size + max slippage cap (default 50 bps), planAutoTwap() in packages/core/src/clmm/depth.ts linearly interpolates single-shot slippage and computes the minimum number of equal child slices (up to 20 slices) and recommended interval needed to keep every fill under budget, reporting exact basis points saved.",
          },
        ],
      },
    ],
  },
  {
    slug: "pine-linter-and-gate",
    group: "Concepts",
    title: "Static Linter & 7-Point Preflight Gate",
    subtitle:
      "How Temper blocks repainting scripts before replay, enforces 7 out-of-sample invariants on a chronological 70/30 split, mints HMAC-signed Gate Passes, and patches failing scripts in one click.",
    sections: [
      {
        id: "static-linter",
        heading: "Static Pine Script AST Risk Linter",
        blocks: [
          {
            type: "p",
            text: "Before any script is eligible for a Gate Pass, lintPineScript() (packages/core/src/linter/rules.ts) strips comments and scans Pine Script v1–v6 source against four deterministic risk rules:",
          },
          {
            type: "table",
            headers: ["Rule ID", "Severity", "What It Detects", "Gate Action"],
            rows: [
              ["LOOKAHEAD_BIAS", "ERROR", "barmerge.lookahead_on or explicit future-bar peeking inside request.security()", "Hard block — refuses Gate Pass"],
              ["REPAINTING_SECURITY", "WARN", "request.security() without barmerge.lookahead_off or [1] bar-close offset", "Surfaced in diagnostics modal"],
              ["INTRABAR_MISMATCH", "WARN", "calc_on_every_tick=true or process_orders_on_close=true mismatching bar-close execution", "Surfaced in diagnostics modal"],
              ["UNBOUNDED_RISK", "WARN", "strategy.entry() with no matching strategy.exit() stop-loss, strategy.close(), or max_drawdown guard", "Surfaced in diagnostics modal"],
            ],
          },
        ],
      },
      {
        id: "preflight-gate",
        heading: "Dual-Window 70/30 Preflight Gate",
        blocks: [
          {
            type: "p",
            text: "evaluatePreFlightGateAsync() splits the loaded candle series strictly chronologically into a 70% Development window (first 70% of bars) and a 30% Unseen Holdout window (final 30% of bars). All 7 pass/fail criteria are evaluated on the Unseen Holdout slice so curve-fitting on historical noise cannot sneak through:",
          },
          {
            type: "table",
            headers: ["#", "Criterion", "Threshold", "Why It Matters"],
            rows: [
              ["1", "Static Lint Errors", "== 0", "Zero lookahead bias allowed in live capital deployment"],
              ["2", "Unseen Holdout Closed Trades", ">= 1", "Prevents silent or over-filtered scripts from passing with zero trades"],
              ["3", "Unseen Holdout Max Drawdown", "<= 15.0%", "Hard ceiling on out-of-sample peak-to-trough equity loss"],
              ["4", "Avg CLMM Slippage Drag", "<= 75 bps", "Volume-weighted slippage estimate penalizing thin off-hours fills"],
              ["5", "Pool Liquidity Floor", ">= $250,000", "Rejects illiquid wrappers vulnerable to single-trade price manipulation"],
              ["6", "Closed-Market Trade Exposure", "<= 25.0%", "Caps share of holdout entries firing outside US regular market hours"],
              ["7", "Basis Spread Breach Rate", "<= 10.0%", "Flags strategies entering during live basis or off-hours gap dislocations (> ±75 bps)"],
            ],
          },
          {
            type: "p",
            text: "When all 7 criteria pass, Temper computes a SHA-256 thresholds_fingerprint over the locked threshold object and mints a 24-hour Gate Pass signed with HMAC-SHA256 (GATE_PASS_SIGNING_SECRET) bound to (gatePassId, scriptSha256, poolAddress, thresholdsFingerprint, expiresAt). Changing even a single character of the Pine source invalidates the Gate Pass.",
          },
        ],
      },
      {
        id: "one-click-patcher",
        heading: "Deterministic 1-click 3-line patcher",
        blocks: [
          {
            type: "p",
            text: "When a strategy fails due to excessive closed-market exposure or CLMM slippage drag, applySessionVolumeFilterDiff() generates a minimal, inspectable 3-line diff restricting entries to weekday US regular market hours (14:00–21:00 UTC Mon–Fri) with volume >= 35% of the 20-bar average:",
          },
          {
            type: "code",
            lang: "pine",
            filename: "Injected US Session + Volume Guard (Pine v5/v6)",
            code: `vol_floor = ta.sma(volume, 20) * 0.35
in_us_session = dayofweek(time, "UTC") != dayofweek.saturday and dayofweek(time, "UTC") != dayofweek.sunday and (timeframe.isdaily or (hour(time, "UTC") >= 14 and hour(time, "UTC") < 21))
// Appended to every strategy.entry() guard:
// ... and in_us_session and volume >= vol_floor`,
          },
          {
            type: "p",
            text: "Following our 53-strategy empirical stress test (PR #56), the patcher automatically detects //@version=4 scripts to emit Pine v4 sma(volume, 20) instead of ta.sma(), patches every if ... strategy.entry() block (both Long and Short), parenthesizes compound or expressions safely, and preserves trailing // comments.",
          },
        ],
      },
    ],
  },
  {
    slug: "metrics-and-passports",
    group: "Concepts",
    title: "Metrics, Bar Replay & Strategy Passports",
    subtitle:
      "Exact definitions for every backtest KPI, TradingView-style Bar Replay streaming mechanics, 3-Way Shadow Calibration, and shareable Strategy Passports with Solana Blinks.",
    sections: [
      {
        id: "net-profit",
        heading: "Net Profit",
        blocks: [
          {
            type: "p",
            text: "Cumulative realized dollar PnL across all closed round-trip trades inside the loaded candle window (up to 1,000 CoinGecko OHLCV bars per fetch), computed locally by OpenPineScript using the script's initial_capital, position sizing, commission, and slippage settings. All metrics are sanitized with Number.isFinite() so 0-trade scripts report $0.00 rather than NaN.",
          },
        ],
      },
      {
        id: "closed-trades",
        heading: "Closed Trades",
        blocks: [
          {
            type: "p",
            text: "Total completed entry-to-exit round trips where a strategy.entry() was closed by strategy.close(), strategy.exit() stop/take-profit, or an opposite-side reversal. Open positions still active on the latest bar are tracked separately in openPosition (and used by the live worker to emit active BUY/SELL signals).",
          },
        ],
      },
      {
        id: "win-rate",
        heading: "Win Rate",
        blocks: [
          {
            type: "p",
            text: "Percentage of closed trades finishing with positive net profit after fees: (Winning Closed Trades / Total Closed Trades) × 100%. Trend-following strategies frequently remain profitable with 35–45% win rates via asymmetric winners, whereas high-win-rate mean-reversion scripts can still fail if tail losses exceed gains.",
          },
        ],
      },
      {
        id: "max-drawdown",
        heading: "Max Drawdown",
        blocks: [
          {
            type: "p",
            text: "Largest historical peak-to-trough percentage decline in strategy equity across the replay window: (Peak Equity − Trough Equity) / Peak Equity × 100%. The 7-Point Preflight Gate enforces <= 15.0% Max Drawdown on the 30% unseen holdout slice; live bots also accept a configurable Max Drawdown Kill Switch.",
          },
        ],
      },
      {
        id: "bar-replay",
        heading: "TradingView-style Bar Replay & streaming KPIs",
        blocks: [
          {
            type: "p",
            text: "TemperChart renders progressive, zero-flicker Bar Replay on TradingView Lightweight Charts (default 1x speed, cyclable to 2x / 5x / 10x, with Pause/Resume, progress bar, timestamp counter, and Skip). On every replay tick, onReplayProgress emits the active bar timestamp so Net Profit, Closed Trades, Win Rate, and Max Drawdown stream live as candles print. Toggling indicator overlays or trade markers updates series in-place via applyOptions({ visible }) without resetting replay progress.",
          },
        ],
      },
      {
        id: "passports-and-blinks",
        heading: "Strategy Passports, 3-Way Shadow & Solana Blinks",
        blocks: [
          {
            type: "p",
            text: "Any strategy that passes the 7-Point Preflight Gate can mint a persistent public Strategy Passport (/passport/[id]) recording its scriptSha256, candleWindowHash, thresholdsFingerprint, all 7 holdout metrics, and 3-Way Shadow Reality Check (comparing Pine Bar-Close vs. CLMM Simulated Fill vs. Live Jupiter Quote Fill in bps).",
          },
          {
            type: "p",
            text: "Each passport exposes a spec-compliant Solana Actions / Blinks v2.1.3 endpoint at GET/POST /api/actions/mirror/[passportId] returning a real serialized unsigned VersionedTransaction (Jupiter Swap V1 + SPL Memo v2 receipt) or an SPL Memo v2 Gate Pass Anchor transaction that any wallet can sign and verify on Solscan.",
          },
        ],
      },
    ],
  },
];
