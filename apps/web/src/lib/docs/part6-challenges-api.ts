import type { DocPage } from "./types";

export const ENGINEERING_API_PAGES: DocPage[] = [
  {
    slug: "engineering-challenges",
    group: "Engineering & API",
    title: "Engineering Challenges & War Stories",
    subtitle:
      "Every real production snag we hit across Solana Mainnet CPI, Jupiter routing, Token-2022, OpenPineScript, CoinGecko APIs, and strict browser CSP — and the exact architectural fix for each.",
    sections: [
      {
        id: "solana-cpi-challenges",
        heading: "Solana Mainnet, Anchor CPI & Jupiter challenges",
        blocks: [
          {
            type: "list",
            items: [
              {
                lead: "1. Jupiter RouteV2 0x1789 → SharedAccountsRoute V1 Breakthrough (PR #63):",
                text: "When executing Jupiter swaps inside temper_firewall via PDA invoke_signed, Jupiter Route and RouteV2 completed the DEX leg and then reverted with 0x1789 (InvalidTokenAccount) because user_destination_token_account belonged to the user wallet rather than policyPda. Direct mainnet simulation proved that switching to Jupiter V1 SharedAccountsRoute (instructionVersion: 'V1', useSharedAccounts: true) credits ownerOutputAta cleanly across Whirlpool (80.6K CU), Meteora DLMM (82.0K CU), and Raydium CLMM (84.9K CU).",
              },
              {
                lead: "2. Solana 1,232-Byte Packet Ceiling (1,233-Byte Overflow, PR #38 & #76):",
                text: "Bundling Ed25519SigVerify + CreateATA + Anchor execute_guarded_swap + Jupiter CPI + SPL Memo v2 hit 'decoded data too large: 1233 bytes (max: 1232 bytes)'. We fixed it by capping Jupiter maxAccounts: 24, skipping wrap/unwrap for pre-wrapped WSOL, and checking connection.getAccountInfo(ownerOutputAta) before appending CreateAssociatedTokenAccountIdempotent (saving ~70–100 bytes on repeat swaps).",
              },
              {
                lead: "3. Proprietary AMMs Rejecting CPI Callers (PR #62):",
                text: "Jupiter occasionally routed through GoonFi V2, which failed with 'Invalid account owner' under PDA CPI. Live bot quotes now route strictly through CPI-safe standard AMMs (Whirlpool, Raydium CLMM, Meteora DLMM, Raydium, Orca V2, Raydium CP) with onlyDirectRoutes: true tried first.",
              },
              {
                lead: "4. Token-2022 Equity Mints & Owner ATA Rewriting (PR #60–#61):",
                text: "xStocks and PreStocks use Token-2022 rather than legacy SPL Token. The runner inspects getAccountInfo(mint).owner onchain to derive the exact Token-2022 ATA and rewrites Jupiter's policyInputAta/policyOutputAta remaining accounts to ownerInputAta/ownerOutputAta while keeping policyPda non-signer in the outer message.",
              },
              {
                lead: "5. Onchain Basis vs. Slippage (0x177b) & WSOL Price Drift (0x1788, PR #65–#66):",
                text: "Using raw quote.outAmount (0 bps slippage) caused 1-lamport AMM ticks to trip PostBalanceInvariantFailed (0x1783), while overly wide slippage pushed implied price past max_basis_bps (0x177b). We switched to slippage-adjusted quote.otherAmountThreshold clamped above the onchain basis floor with a 5 bps cushion, added a 3% SOL drift wrap buffer on setup, and capped final partial fills cleanly when remaining WSOL is slightly shy.",
              },
              {
                lead: "6. Anchoring Ed25519 Attestation Time & Reliable Tx Confirmation (PR #39 & #88):",
                text: "Local Surfpool forks and clock-skewed VPS nodes tripped StalePriceAttestation when using Date.now() — fixed by anchoring attestedAtUnix to Solana cluster getBlockTime(slot). Legacy 30s confirmTransaction() timeouts were replaced with getSignatureStatuses RPC polling + periodic rebroadcast.",
              },
            ],
          },
        ],
      },
      {
        id: "pine-and-web-challenges",
        heading: "Pine Script engine, CoinGecko & strict CSP challenges",
        blocks: [
          {
            type: "list",
            items: [
              {
                lead: "7. Browser Web Worker Blocked by Strict CSP (PR #71):",
                text: "OpenPineScript uses new Function(...) internally, which production Caddyfile's strict CSP (no 'unsafe-eval') blocked in the browser Web Worker, silently returning empty indicator series. Moving evaluation to server-side POST /api/pine/run inside Node worker_threads preserved strict browser CSP while restoring full indicator overlays and Bar Replay.",
              },
              {
                lead: "8. HTTP 413 Payload Too Large on 1,000 Candles (PR #73):",
                text: "Raising CoinGecko OHLCV fetches from 500 to 1,000 bars (~120 KB JSON) exceeded Caddy's 64 KB DoS body limit when posted back to /api/pine/run. Refactoring /api/pine/run to accept only { source, poolAddress, symbol, timeframe } (~3 KB) and read candles from the server's 60s cache solved both performance and security.",
              },
              {
                lead: "9. OpenPineScript Millisecond Timestamps & Live sim.position (FL-006 & FL-008):",
                text: "OpenPineScript expects Unix milliseconds for hour(time, 'UTC') / dayofweek() (passing seconds evaluated everything as Jan 1970) and tracks active entries in sim.position rather than sim.trades. Normalizing timestamps and exposing openPosition fixed both session filtering and live entry-bar detection.",
              },
              {
                lead: "10. Raydium CLMM /liquidity_events HTTP 400 & Ondo *on Illiquidity (FL-001 & FL-002):",
                text: "CoinGecko's /liquidity_events endpoint does not support Raydium CLMM or Orca, and Ondo *on tokens have near-zero AMM liquidity. Temper models CLMM depth via 5-tier live Jupiter Quote Ladders and enforces a curated 41-pool allowlist across xStocks, Backpack Securities, and PreStocks.",
              },
              {
                lead: "11. Eliminating Ghost Bots & Duplicate Security Headers (PR #52 & #82):",
                text: "Canceled wallet signatures previously left orphaned bot records — fixed by pre-simulating setup transactions before persistence, creating LIVE bots in PAUSED state until setupSignature confirms, and deleting immediately on cancel. Caddy's deferred overwrite operator (>) eliminated duplicate upstream Next.js security headers.",
              },
              {
                lead: "12. Pine v4 ta.sma & Multi-Entry 1-Click Patcher (PR #56):",
                text: "Our 53-strategy real-world stress test revealed that injecting Pine v5 ta.sma() broke //@version=4 scripts and stopping after the first strategy.entry() left short legs unguarded. Updating applySessionVolumeFilterDiff() to detect version headers and patch every entry block fixed both immediately.",
              },
            ],
          },
        ],
      },
    ],
  },
  {
    slug: "api-reference",
    group: "Engineering & API",
    title: "HTTP API Reference",
    subtitle:
      "Complete specification of all 22 REST, Pine execution, Solana Actions / Blinks, SIWS wallet authentication, and automated trading endpoints exposed by temper-web.",
    sections: [
      {
        id: "market-data-endpoints",
        heading: "Market data & health endpoints",
        blocks: [
          {
            type: "table",
            headers: ["Method", "Endpoint", "Auth / Rate Limit", "Description"],
            rows: [
              ["GET", "/api/health", "Public", "Service status, webhook mode (LIVE_TRADINGVIEW vs. LOCAL_NO_SUB), telemetry mode, and uptime"],
              ["GET", "/api/health/market-data", "Public (redacted)", "CoinGecko API telemetry health status (quota/plan details redacted for unauthenticated callers)"],
              ["GET", "/api/pools", "Public (30/min on ?query=)", "Returns 41 curated tokenized equity pools, or searches arbitrary Solana pools via CoinGecko when ?query=<term> is provided"],
              ["GET", "/api/pools/[address]/ohlcv", "Public", "Up to 1,000 normalized OHLCV bars (timeframe=5m|15m|1h|1d) with market regime tags (60s cache)"],
              ["GET", "/api/pools/[address]/basis", "Public", "Live Solana pool price vs. Pyth Hermes / CoinGecko global reference price and basisBps (15s cache)"],
              ["GET", "/api/pools/[address]/depth", "Public", "5-tier live Jupiter Swap V1 depth ladder ($100 → $50K) + Auto-TWAP slice plan (?orderUsd=&maxSlippageBps=)"],
              ["GET", "/api/pools/icon/[mint]", "Public (immutable 1y)", "Permanent server-cached CoinGecko equity icon binary with monogram fallback"],
            ],
          },
        ],
      },
      {
        id: "pine-gate-firewall-endpoints",
        heading: "Pine sandbox, Preflight Gate & Risk Firewall endpoints",
        blocks: [
          {
            type: "table",
            headers: ["Method", "Endpoint", "Auth / Rate Limit", "Description"],
            rows: [
              ["POST", "/api/pine/run", "Public (30/min)", "Executes static linter + sandboxed OpenPineScript backtest in Node worker_threads on server-cached 1,000 candles ({ source, poolAddress, symbol, timeframe })"],
              ["POST", "/api/gate/evaluate", "Public", "Runs chronological 70/30 Dual-Window Preflight Gate, returns 7 criteria + 1-click patch diff, and mints HMAC-SHA256 24h Gate Pass on PASS"],
              ["POST", "/api/firewall/check", "Public", "Evaluates Pre-Trade Risk Firewall policy (Gate Pass, allowlist, kill-switch, notional, liquidity, basis cap) and builds compact SPL Memo v2 payload"],
              ["GET / POST", "/api/webhook/tv", "Secret-gated in prod", "Ingests live TradingView Premium bar-close alerts (or local simulations), runs Risk Firewall + live Jupiter 3-Way Shadow calibration"],
            ],
          },
        ],
      },
      {
        id: "passports-actions-endpoints",
        heading: "Strategy Passports & Solana Actions / Blinks endpoints",
        blocks: [
          {
            type: "table",
            headers: ["Method", "Endpoint", "Auth / Rate Limit", "Description"],
            rows: [
              ["GET / POST", "/api/passports", "Public", "Lists persisted + sample Strategy Passports, or mints a new public Passport from a passing Gate evaluation"],
              ["GET", "/api/passports/[id]", "Public", "Returns a single Strategy Passport JSON record (metrics, Gate Pass, 3-Way Shadow, anchored Solscan signature)"],
              ["POST", "/api/passports/[id]/anchor", "Public", "Verifies an onchain SPL Memo v2 transaction signature on Solana RPC and permanently binds solscanMemoTxSignature to the Passport (409 if already anchored)"],
              ["GET / POST", "/api/actions/mirror/[passportId]", "Public (rate-limited)", "Spec-compliant Solana Actions / Blinks v2.1.3 endpoint returning a serialized unsigned VersionedTransaction (Jupiter Swap V1 + SPL Memo v2 or Memo Anchor)"],
            ],
          },
        ],
      },
      {
        id: "auth-and-bots-endpoints",
        heading: "SIWS Wallet Auth & Automated Trading Bot endpoints",
        blocks: [
          {
            type: "table",
            headers: ["Method", "Endpoint", "Auth / Rate Limit", "Description"],
            rows: [
              ["POST", "/api/auth/nonce", "Public", "Issues a single-use Sign-In With Solana (SIWS) nonce challenge for wallet Ed25519 signature verification"],
              ["POST", "/api/auth/verify", "Public", "Verifies Ed25519 wallet signature over nonce and sets HttpOnly; SameSite=Strict HMAC session cookie"],
              ["GET / DELETE", "/api/auth/session", "Session cookie", "Returns authenticated wallet pubkey or clears session on disconnect / wallet account switch"],
              ["POST", "/api/bots/simulate", "Public", "Zero-signature 1-Cycle Dry-Run Simulator: reads live wallet Solana balances + live CoinGecko basis + Jupiter V1 dry quotes"],
              ["GET / POST", "/api/bots", "Strict SIWS Session", "Lists authenticated owner's deployed bots (never exposes Pine ciphertext), or pre-simulates Policy PDA setup tx and registers AES-256-GCM encrypted bot"],
              ["PATCH / DELETE", "/api/bots/[id]", "Strict SIWS Owner", "Confirms setupSignature (PAUSED → ACTIVE), pauses/resumes/revokes bot, or permanently deletes a revoked/uninitialized bot"],
              ["POST", "/api/bots/[id]/tick", "Strict SIWS Owner", "Triggers an immediate manual evaluation & guarded execution tick (force: true) for the specified bot"],
            ],
          },
        ],
      },
    ],
  },
];
