import type { DocPage } from "./types";

export const SECURITY_BENCHMARKS_PAGES: DocPage[] = [
  {
    slug: "security-hardening",
    group: "Security & Benchmarks",
    title: "Security Architecture & Audit Remediation",
    subtitle:
      "Every security control across Temper's web app, worker, and Solana Anchor program — verified by automated static regression and live defensive HTTP test suites (F-01 through F-12).",
    sections: [
      {
        id: "audit-matrix",
        heading: "Remediation matrix (F-01 through F-12)",
        blocks: [
          {
            type: "p",
            text: "Temper underwent a full codebase and live-staging security audit remediating every Critical, High, Medium, and Low finding (enforced continuously in tests/security-config-and-routes.test.mjs and tests/staging-defensive-verify.test.mjs):",
          },
          {
            type: "table",
            headers: ["ID", "Control", "Enforcement Detail"],
            rows: [
              ["F-01", "Sign-In With Solana (SIWS) Wallet Auth", "Single-use Ed25519 nonces (/api/auth/nonce → /verify → /session), HttpOnly; SameSite=Strict HMAC cookies, strict ownerWallet IDOR checks on all /api/bots* routes, and automatic session clear on wallet account switch"],
              ["F-02 / F-11", "Fail-Closed Production Secrets", "TEMPER_BOT_ENCRYPTION_KEY and GATE_PASS_SIGNING_SECRET throw at runtime if unset in production (with NEXT_PHASE build guard)"],
              ["F-03", "Authenticated Webhook Intake", "POST /api/webhook/tv fails closed without TEMPER_WEBHOOK_SECRET in production; unauthenticated GET redacts live TradingView events"],
              ["F-04", "Dependency & Body Hardening", "Upgraded Next.js 16.5.1, Drizzle 0.45.4, Zod 4.6.7, PostCSS 8.5.35 (0 Critical, 0 High advisories); Caddy 64 KB request body cap"],
              ["F-05", "Onchain PDA-Only Delegation & Swap CPI", "SPL/Token-2022 Approve delegates strictly to PolicyAccount PDA (never worker EOA); execute_guarded_swap enforces pre/post balance invariants onchain"],
              ["F-06", "Strict CSP & Deferred Security Headers", "Production Caddyfile removes unsafe-eval, narrows connect-src, and uses deferred overwrite (>) on all 8 security headers (HSTS, CSP, COOP, CORP, nosniff)"],
              ["F-07 / F-08", "Trusted Client IP & Rate Limiting", "Caddy forwards trusted X-Real-IP; rate limiter prefers X-Real-IP / rightmost X-Forwarded-For across /api/pine/run, /api/bots*, /api/pools, and /api/actions/mirror/*"],
              ["F-09", "Atomic Disk Persistence", "JSON stores (bots, passports, webhooks) write to unique UUID temp files before atomic rename and protect anchored passports from eviction"],
              ["F-10", "Outbound SSRF Redirect Block", "All server-side MarketDataClient and Jupiter quote fetches set redirect: 'error'"],
              ["F-12", "Sandboxed Pine Execution", "Server-side Pine execution runs inside node:worker_threads with hard worker.terminate() timeout"],
            ],
          },
        ],
      },
      {
        id: "aes-encryption",
        heading: "AES-256-GCM strategy encryption at rest",
        blocks: [
          {
            type: "p",
            text: "Every deployed bot's .pine strategy source is encrypted at rest using authenticated AES-256-GCM (packages/core/src/bots/crypto.ts) with a key derived from TEMPER_BOT_ENCRYPTION_KEY bound to the owner's Solana wallet public key. Only the SHA-256 hash is stored in plaintext; ciphertext is never exposed in public API responses and is decrypted strictly in ephemeral worker memory during scheduled bar evaluations.",
          },
        ],
      },
      {
        id: "error-and-ui-hygiene",
        heading: "Automated error & UI copy hygiene",
        blocks: [
          {
            type: "p",
            text: "tests/ui-copy-hygiene.test.mjs and packages/core/src/tests/error-hygiene-property.test.ts statically verify that no raw Error.message, stack trace, internal snake_case backend variable, or monospace fallback leaks into user-facing UI components.",
          },
        ],
      },
    ],
  },
  {
    slug: "stress-test-benchmark",
    group: "Security & Benchmarks",
    title: "53-Strategy Live Stress-Test Benchmark",
    subtitle:
      "Empirical validation of Temper's OpenPineScript engine, static linter, 7-Point Preflight Gate, and 1-click patcher against 53 real open-source Pine Script strategies on live CoinGecko Solana equity bars.",
    sections: [
      {
        id: "benchmark-setup",
        heading: "Test corpus & live market data",
        blocks: [
          {
            type: "p",
            text: "Rather than testing only toy examples, we cloned 53 unmodified open-source .pine strategies from GitHub — 48 from Alorse/pinescript-strategies (trend, momentum, mean-reversion, grid, MTF), 4 from xsodus/tradingview-strategies (including Logistic Regression and Pine v6 Supertrend), and 1 from handiko/RSI-2-Stock-Trading-Strategy-Pinescript — spanning 22 Pine v4, 29 Pine v5, 1 Pine v6, and 1 unspecified script.",
          },
          {
            type: "p",
            text: "Every script was run through @temper/core (lintPineScript → runPineBacktest → evaluatePreFlightGate → 1-click suggestedPatch) against 500 live CoinGecko 1h OHLCV bars (2026-11-22 23:00 UTC → 2026-12-13 18:00 UTC, covering 3 full weekends) on Raydium CLMM NVDAx / USDC and TSLAx / USDC.",
          },
        ],
      },
      {
        id: "headline-results",
        heading: "Headline benchmark results",
        blocks: [
          {
            type: "table",
            headers: ["Benchmark Metric", "Result", "Detail"],
            rows: [
              ["Real .pine strategies tested", "53", "22 v4, 29 v5, 1 v6, 1 unspecified"],
              ["Zero-rewrite compile & run rate", "52 / 53 (98.1%)", "0 uncaught crashes; only 1 boilerplate template (StratBase.pine) had a syntax error"],
              ["Strategies generating live trades", "39 / 52 (75.0%)", "Replayed on live CoinGecko NVDAx / USDC 1h candles"],
              ["Static Linter catches", "2 hard blocks · 11 warnings", "6 LOOKAHEAD_BIAS errors, 13 REPAINTING_SECURITY warnings, 3 UNBOUNDED_RISK warnings"],
              ["7-Point Preflight Gate (NVDAx 1h)", "45 / 52 FAIL (86.5%) · 7 PASS", "Proves naive 24/7 community scripts fail on tokenized-equity liquidity & closed hours"],
              ["7-Point Preflight Gate (TSLAx 1h)", "50 / 52 FAIL (96.2%) · 2 PASS", "Even stricter failure rate on thinner off-hours TSLAx CLMM depth"],
              ["1-Click Session/Volume Patch", "14 offered · 2 flipped FAIL → PASS", "Flipped xsodus-logistic-regression.pine (ML) and EMA Moving away Strategy [Alorse].pine to PASS"],
            ],
          },
        ],
      },
      {
        id: "failure-breakdown",
        heading: "Why 45 of 52 strategies failed on live NVDAx (1h)",
        blocks: [
          {
            type: "table",
            headers: ["Preflight Gate Criterion", "Strategies Failed"],
            rows: [
              ["MIN_TRADES_EXECUTED (0 closed trades in 30% unseen holdout)", "27"],
              ["MAX_CLOSED_MARKET_TRADE_SHARE_PCT (> 25% entries outside US market hours)", "17"],
              ["MAX_AVG_SLIPPAGE_DRAG_BPS (> 75 bps average CLMM slippage drag)", "7"],
              ["STATIC_LINT_ERRORS (LOOKAHEAD_BIAS hard block)", "2"],
            ],
          },
        ],
      },
      {
        id: "case-studies",
        heading: "Standout real-world case studies",
        blocks: [
          {
            type: "list",
            ordered: true,
            items: [
              {
                lead: "Lookahead Trap Caught (Javo v1 [Repaint].pine):",
                text: "Hard-blocked by Temper's static LOOKAHEAD_BIAS linter even though its unseen holdout replay appeared clean (17.86 bps slippage, 0% closed-market exposure).",
              },
              {
                lead: "Off-Hours Liquidity Wipeout (Exceeded candle.pine & MACD + DMI.pine):",
                text: "Both executed 100% of their unseen holdout trades during closed US market hours, incurring 156.60 bps and 136.25 bps average CLMM slippage drag respectively.",
              },
              {
                lead: "1-Click Patch Saves Real ML Strategy (xsodus-logistic-regression.pine):",
                text: "Fired 33 trades (10 in unseen holdout) with 90% closed-market entries and 75.57 bps slippage (FAIL). Applying Temper's 1-click 3-line US-session + volume guard flipped it directly to PASS.",
              },
              {
                lead: "Pine Script v6 Native Compatibility (xsodus-supertrend-strategy.pine):",
                text: "Compiled and passed 7/7 Gate criteria out of the box (11.70 bps slippage, 0% off-hours exposure) — now included as a built-in production preset.",
              },
            ],
          },
        ],
      },
    ],
  },
];
