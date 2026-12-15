import type { DocPage } from "./types";

export const ARCHITECTURE_PAGES: DocPage[] = [
  {
    slug: "system-overview",
    group: "Architecture",
    title: "Architecture Overview & Repository Layout",
    subtitle:
      "How @temper/core, @temper/web, @temper/worker, and the Solana Anchor program fit together into a single deterministic pipeline — and what is enforced by code vs. measured.",
    sections: [
      {
        id: "monorepo-layout",
        heading: "Monorepo layout",
        blocks: [
          {
            type: "code",
            lang: "text",
            filename: "Repository Structure",
            code: `temper/
├── anchor/
│   └── programs/temper-firewall/src/lib.rs   # 975-line Rust Anchor Risk Firewall (Mainnet & Devnet)
├── packages/core/src/
│   ├── market-data/   # CoinGecko Pro/Analyst client, Pyth Hermes basis, 41 curated pools, fixtures
│   ├── linter/        # Static Pine Script v1–v6 AST risk linter (4 rules)
│   ├── pine/          # OpenPineScript runner, worker_threads sandbox, lever-hints, 10 presets
│   ├── clmm/          # 5-tier live Jupiter Swap V1 depth ladder & Auto-TWAP sizer
│   ├── gate/          # 70/30 Dual-Window Preflight Gate, HMAC Gate Pass, 1-click 3-line patcher
│   ├── firewall/      # Offchain pre-trade Risk Firewall & chained violation audit records
│   ├── solana/        # Anchor Policy PDA SDK, 135B Ed25519 attestation, Jupiter CPI, SPL Memo v2
│   ├── bots/          # AES-256-GCM bot store, 1-cycle simulator, two-way BUY/SELL worker runner
│   └── shadow/        # 3-Way Shadow calibration, persistent Strategy Passports, webhook intake
├── apps/web/src/
│   ├── app/           # Next.js 16 App Router (Marketing, /app/*, /docs/*, /passport/*, 22 API routes)
│   ├── components/    # PineTerminal, TemperChart, DeployLiveBotPanel, CycleSimulationCanvas, Docs shell
│   └── lib/           # SIWS wallet auth, rate limiter, CoinGecko icon cache, workspace memory
├── apps/worker/src/   # 24/7 PM2 autonomous bot scheduler & WebSocket evaluator
├── deploy/lightsail/  # Caddyfile (strict CSP, 64KB cap, deferred headers), ecosystem.config.cjs
└── tests/             # Bootstrap, UI copy hygiene, F-01..F-12 security regression & live staging suites`,
          },
        ],
      },
      {
        id: "data-and-execution-flow",
        heading: "End-to-end data & execution flow",
        blocks: [
          {
            type: "list",
            ordered: true,
            items: [
              {
                lead: "Market Data Layer (CoinGecko Pro + Pyth Hermes):",
                text: "MarketDataClient fetches up to 1,000 Solana DEX OHLCV bars per request (cached 60s), live pool TVL/volume (cached 60s), recent pool trades, arbitrary Solana pool searches, and permanent CoinGecko equity icons cached under public/equities/. Cross-venue basis pairs CoinGecko pool spot with Pyth Hermes US Equity feeds.",
              },
              {
                lead: "Sandboxed Pine Evaluation (Server worker_threads):",
                text: "Both /api/pine/run, /api/gate/evaluate, and the 24/7 worker execute OpenPineScript inside isolated Node worker_threads with hard wall-clock termination timeouts (8,000ms for 1,000-bar backtests), protecting both server availability and strict browser CSP.",
              },
              {
                lead: "Pre-Deploy 1-Cycle Dry-Run Simulator:",
                text: "Before any wallet signature is requested, POST /api/bots/simulate reads the user's live Solana balances (SOL, WSOL, USDC, equity ATA) and fetches real Jupiter Swap V1 dry quotes to preview exact timestamps, token deltas, and firewall halts.",
              },
              {
                lead: "Non-Custodial Onchain Settlement:",
                text: "The user signs a single Policy PDA setup transaction (initialize_policy + bounded SPL/Token-2022 Approve to policyPda). On every live signal, the worker builds one atomic Solana VersionedTransaction containing Ed25519SigVerify + temper_firewall::execute_guarded_swap (CPI → Jupiter SharedAccountsRoute V1) + SPL Memo v2.",
              },
            ],
          },
        ],
      },
      {
        id: "honesty-boundary",
        heading: "Honesty boundary: enforced by code vs. measured",
        blocks: [
          {
            type: "table",
            headers: ["Claim", "Enforcement Mechanism", "Boundary"],
            rows: [
              ["Static LOOKAHEAD_BIAS rejection", "Preflight Gate hard-blocks barmerge.lookahead_on", "Enforced by code (always)"],
              ["HMAC Gate Pass bound to .pine SHA-256", "Worker, webhook & Blink routes reject missing/expired/mismatched hashes", "Enforced by code (always)"],
              ["Per-order USD cap, 24h cap & mint allowlist", "Verified atomically onchain inside PolicyAccount PDA before Jupiter CPI", "Enforced onchain (Solana consensus)"],
              ["Onchain basis spread cap (±bps)", "135-byte Ed25519 signed CoinGecko attestation verified via Sysvar1nstructions", "Enforced onchain (Solana consensus)"],
              ["Post-swap token balance invariants", "Anchor verifies 0 < spent <= input_amount and received >= min_output_amount", "Enforced onchain (Solana consensus)"],
              ["3-Way Shadow fill drift (bps)", "Compares Pine Bar-Close vs. CLMM Sim vs. Live Jupiter Quote", "Measured & logged"],
              ["Future strategy profitability", "Operational PASS certifies risk & execution integrity, never future returns", "Explicitly out of scope"],
            ],
          },
        ],
      },
    ],
  },
  {
    slug: "backtest-engine",
    group: "Architecture",
    title: "Backtest Engine & Pine Sandbox",
    subtitle:
      "How Temper runs unmodified TradingView Pine Script v1–v6 strategies deterministically inside a timeout-bounded Node worker_threads sandbox while keeping browser CSP free of unsafe-eval.",
    sections: [
      {
        id: "zero-rewrite-runtime",
        heading: "Zero-rewrite OpenPineScript execution",
        blocks: [
          {
            type: "p",
            text: "Temper embeds OpenPineScript (^0.2.2) inside @temper/core (packages/core/src/pine/runner.ts) so traders can paste or drop any .pine file (v1 through v6) and run identical logic in both the Backtester and the 24/7 execution worker.",
          },
          {
            type: "list",
            items: [
              {
                lead: "Millisecond Timestamp Normalization (FL-006):",
                text: "Lightweight Charts uses Unix seconds, whereas Pine Script's hour(time, 'UTC') and dayofweek(time, 'UTC') expect Unix milliseconds. runPineBacktest() converts input candle timestamps to milliseconds before Session.runHistory() and normalizes returned trade and equity timestamps back to seconds.",
              },
              {
                lead: "Open Position Exposure (FL-008):",
                text: "OpenPineScript only appends completed round-trips to sim.trades; an active position opened on the latest bar lives in sim.position. Temper extracts openPosition onto PineExecutionResult so live bots trigger on the exact entry bar instead of waiting for exit.",
              },
              {
                lead: "Finite Metric Sanitization (FL-009):",
                text: "Zero-trade scripts cause OpenPineScript to return NaN for percentProfitable. Every numeric output passes through finite() so the UI and APIs never emit NaN or Infinity.",
              },
              {
                lead: "Pine Lever Auto-Sync:",
                text: "extractPineLeverHints() parses uploaded .pine files to auto-sync trade direction, timeframe, order size (when default_qty_type=strategy.cash), and strategy.risk.max_drawdown into the Terminal controls, warning if manual overrides diverge.",
              },
            ],
          },
        ],
      },
      {
        id: "server-sandbox",
        heading: "Server-side worker_threads sandbox & strict CSP",
        blocks: [
          {
            type: "p",
            text: "OpenPineScript compiles transpiled Pine code via new Function(...) internally. Under production Caddyfile's strict Content-Security-Policy (no 'unsafe-eval'), executing OpenPineScript inside a browser Web Worker is blocked by the browser.",
          },
          {
            type: "p",
            text: "Temper solves both security and browser CSP in one stroke: POST /api/pine/run (rate-limited to 30/min, Zod-validated) executes lintPineScript() + runPineBacktestSandboxed() inside a dedicated Node worker_threads worker (packages/core/src/pine/sandbox.ts) with an 8,000ms hard worker.terminate() kill-switch against infinite loops or CPU exhaustion.",
          },
          {
            type: "callout",
            tone: "tip",
            title: "Eliminating HTTP 413 on 1,000-candle backtests",
            text: "After raising CoinGecko OHLCV fetches from 500 to 1,000 candles, posting the full 1,000-bar array (~120 KB) from the browser exceeded Caddy's 64 KB DoS body limit. POST /api/pine/run instead accepts only { source, poolAddress, symbol, timeframe } (~3 KB) and reads the 1,000 bars directly from the server's 60-second MarketDataClient cache.",
          },
        ],
      },
      {
        id: "curated-presets",
        heading: "Production Pine presets",
        blocks: [
          {
            type: "p",
            text: "Temper ships with production-tested presets spanning naïve 24/7 baselines, US-session guarded strategies, real open-source community scripts, and fast live-execution tests: Nasdaq EMA Cross (Naive 24/7), US Session + Volume Guarded EMA, Xsodus Supertrend V3 (Pine v6), Xsodus Logistic Regression (Guarded), US Session EMA-RSI Momentum, Micro Live RSI-5 Mean Reversion, NVDAx Hourly DCA, NVDAx 5m DCA (Live Test), and NVDAx 5m Sell (Live Test).",
          },
        ],
      },
    ],
  },
  {
    slug: "automated-trading",
    group: "Architecture",
    title: "Automated Trading & 24/7 Worker",
    subtitle:
      "How uploaded Pine strategies move from 1-Cycle Dry-Run Simulation to AES-256-GCM encrypted live bots executing two-way BUY/SELL swaps on Solana Mainnet.",
    sections: [
      {
        id: "cycle-simulation",
        heading: "1-Cycle Dry-Run Simulation (zero signature)",
        blocks: [
          {
            type: "p",
            text: "Before signing an onchain Policy PDA, traders can click Simulate 1 Cycle (POST /api/bots/simulate). simulateOneCycle() in packages/core/src/bots/simulator.ts reads the connected wallet's real Solana balances (native SOL, WSOL, USDC, and Token-2022/SPL equity ATA), fetches live CoinGecko basis and live Jupiter Swap V1 dry quotes, and renders a serpentine CycleSimulationCanvas showing exact timestamps, Sold/Bought amounts, running balances, and any firewall or balance halts — with zero wallet signature and zero funds spent.",
          },
        ],
      },
      {
        id: "bot-lifecycle",
        heading: "Ghost-free deployment & AES-256-GCM encryption",
        blocks: [
          {
            type: "list",
            ordered: true,
            items: [
              {
                lead: "Pre-Simulation Before Persistence:",
                text: "POST /api/bots builds the owner's Policy PDA setup transaction (initialize_policy + optional WSOL wrap + bounded SPL/Token-2022 Approve to policyPda) and runs connection.simulateTransaction({ sigVerify: false }) server-side before saving, surfacing exact errors (like insufficient rent SOL) prior to the wallet popup.",
              },
              {
                lead: "Encrypted Strategy Storage:",
                text: "The .pine source is encrypted at rest with authenticated AES-256-GCM (packages/core/src/bots/crypto.ts) using a key bound to TEMPER_BOT_ENCRYPTION_KEY and ownerWallet. Ciphertext is never returned by any API endpoint — only the SHA-256 fingerprint is visible.",
              },
              {
                lead: "Atomic Activation & Zero Ghost Bots:",
                text: "LIVE bots are created in PAUSED state until the wallet confirms setupSignature via PATCH /api/bots/[id] (which flips status to ACTIVE). If the user cancels signing, the UI immediately calls DELETE /api/bots/[id].",
              },
              {
                lead: "Reliable Confirmation & Initial Settling Delay:",
                text: "Client setup confirmation uses RPC getSignatureStatuses polling + periodic rebroadcast rather than legacy 30s confirmTransaction. On the worker side, INITIAL_POST_DEPLOY_DELAY_MS (25s) plus a Policy PDA getAccountInfo confirmation check prevents premature 0xbc4 AccountNotInitialized ticks.",
              },
            ],
          },
        ],
      },
      {
        id: "two-way-signals",
        heading: "Two-way BUY/SELL resolution & worker concurrency",
        blocks: [
          {
            type: "p",
            text: "apps/worker/src/index.ts polls active bots every 10 seconds (minimum 5s) with cycle-level and per-bot mutex locks (preventing overlapping swaps on fast schedules). On each tick:",
          },
          {
            type: "list",
            items: [
              {
                lead: "Two-Way Signal Resolution (resolveBotSignalFromBacktest):",
                text: "Open long position → BUY; open short position → SELL; long position closed within the recent bar window → SELL. Traders can also pin Trade Direction to Both (Pine), Buy Only, or Sell Only, and Execution Frequency to Candle, Secs, Mins, or Hours (15s–24h).",
              },
              {
                lead: "Per-Candle Deduplication & UTC Cap Rollover:",
                text: "Scheduled ticks deduplicate on lastBarTimeSec so a 5m/1h candle executes once per bar close, while manual Run Tick (force: true) executes immediately. Daily spend resets at 00:00 UTC and duplicate cap-block logs are collapsed per (bot, reason, UTC day).",
              },
              {
                lead: "Three Distinct Execution Statuses:",
                text: "Every attempt is logged on /app/terminal/[pda] as EXECUTED (green, with clickable Solscan tx signature), BLOCKED (amber — intentional Risk Firewall policy guard such as basis breach, daily cap, or insufficient delegated balance), or FAILED (red — technical RPC, simulation, or tx-size error).",
              },
            ],
          },
        ],
      },
    ],
  },
];
