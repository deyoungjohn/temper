import type { DocPage } from "./types";

export const GETTING_STARTED_PAGES: DocPage[] = [
  {
    slug: "welcome",
    group: "Getting Started",
    title: "Introduction",
    shortTitle: "Introduction",
    subtitle:
      "Temper is how stock traders take Pine Script strategies live on 24/7 Solana tokenized equities. You drop in any TradingView script, stress-test it against 1,000 real CoinGecko candles and live Jupiter depth, lock spend and basis caps inside a non-custodial Solana Anchor Policy PDA, and execute two-way swaps with zero protocol fees.",
    sections: [
      {
        id: "why-it-exists",
        heading: "Why it exists",
        blocks: [
          {
            type: "callout",
            tone: "info",
            text: "These pages are for developers and the curious: how Temper is built, why every guardrail works the way it does, the Anchor program and Jupiter CPI mechanics behind it, and our 53-strategy benchmark. If you only want to try the app, launch /demo or /app instead.",
          },
          {
            type: "p",
            text: "TradingView serves 100M+ traders and investors worldwide and hosts 150,000+ community-published Pine Script indicators, strategies, and libraries (~50% open-source). As US equities migrate onto 24/7 Solana tokenized pools (xStocks, Backpack Securities, and PreStocks), stock traders face a structural trap: scripts written for Nasdaq/NYSE regular hours break silently on 24/7 concentrated-liquidity AMMs.",
          },
          {
            type: "p",
            text: "A strategy that looks profitable on a TradingView chart can lose money live on Solana for four concrete reasons: lookahead or repainting bugs, thin weekend/after-hours Raydium CLMM depth, cross-venue basis dislocations when Wall Street is closed, and unconstrained execution bots with custodial or unbounded allowances.",
          },
          {
            type: "p",
            text: "Temper removes all four at the root without requiring traders to rewrite their scripts. Every strategy passes through four deterministic stages before a single USDC or SOL moves: static AST forensics, 70/30 unseen-holdout replay on 1,000 live CoinGecko candles, live Jupiter Swap V1 depth & basis sizing, and a non-custodial Solana Anchor Policy PDA enforcing caps onchain.",
          },
        ],
      },
      {
        id: "zero-protocol-fees",
        heading: "Zero protocol fees",
        blocks: [
          {
            type: "callout",
            tone: "tip",
            title: "0% Temper protocol or swap fees",
            text: "Temper takes zero fees — 0% swap fee, 0% platform markup, and 0% subscription fee. Traders pay only standard Solana network gas, refundable PolicyAccount PDA rent (reclaimed via close_policy), and the underlying Solana DEX/LP pool fees quoted transparently by Jupiter.",
          },
        ],
      },
      {
        id: "four-stage-pipeline",
        heading: "The four-stage safety pipeline",
        blocks: [
          {
            type: "list",
            ordered: true,
            items: [
              {
                lead: "Static Pine AST Risk Linter:",
                text: "Scans Pine Script v1–v6 source for lookahead bias (hard block), repainting request.security() calls, intrabar fill mismatches, and unbounded risk.",
              },
              {
                lead: "Dual-Window 70/30 Preflight Gate:",
                text: "Replays up to 1,000 live CoinGecko Solana OHLCV candles inside a timeout-bounded Node worker_threads sandbox, enforces 7 hard invariants on the 30% unseen holdout slice, and mints an HMAC-SHA256 signed 24h Gate Pass bound to the exact .pine SHA-256.",
              },
              {
                lead: "Live CLMM Depth & Cross-Venue Basis Engine:",
                text: "Samples 5-tier live Jupiter Swap V1 quotes ($100 to $50K) for Auto-TWAP sizing and compares live Solana DEX pool prices against CoinGecko cross-venue global equity reference prices (zero external oracle dependency).",
              },
              {
                lead: "Non-Custodial Onchain Risk Firewall (temper_firewall):",
                text: "An upgradeable Solana Anchor program deployed on Mainnet (CepDtkCzjkvJxqYqU4djbYaUG3auV8gdwjAWeZWSuwL4) that verifies signed 135-byte CoinGecko Ed25519 basis attestations, enforces per-order and 24h USD spend caps, executes Jupiter SharedAccountsRoute V1 via PDA-signed CPI, and attaches a compact SPL Memo v2 receipt.",
              },
            ],
          },
        ],
      },
      {
        id: "where-to-start",
        heading: "Where to start",
        blocks: [
          {
            type: "cards",
            items: [
              {
                title: "Quickstart & Deployment",
                description: "Clone, run locally in zero-key fixture mode, or deploy web + 24/7 worker on AWS Lightsail.",
                href: "/docs/quickstart",
              },
              {
                title: "Live Mainnet Addresses & Registry",
                description: "Inspect the deployed Anchor Program ID, SPL Memo v2, and 41 curated Solana tokenized equity pools.",
                href: "/docs/live-addresses",
              },
              {
                title: "Onchain Anchor Risk Firewall",
                description: "Deep dive into PolicyAccount PDAs, 135-byte Ed25519 attestations, and atomic Jupiter CPI.",
                href: "/docs/anchor-firewall",
              },
              {
                title: "53-Strategy Live Stress Test",
                description: "Empirical benchmark of 53 real open-source Pine scripts replayed on live NVDAx & TSLAx 1h bars.",
                href: "/docs/stress-test-benchmark",
              },
              {
                title: "Engineering Challenges",
                description: "Real production war stories: 1,232-byte tx limits, Jupiter SharedAccountsRoute V1, Token-2022 ATAs, and CSP.",
                href: "/docs/engineering-challenges",
              },
              {
                title: "HTTP API Reference",
                description: "Complete request/response specification for all 22 REST, Solana Actions, and SIWS auth endpoints.",
                href: "/docs/api-reference",
              },
            ],
          },
        ],
      },
    ],
  },
  {
    slug: "quickstart",
    group: "Getting Started",
    title: "Quickstart & Deployment",
    subtitle:
      "Run Temper locally in under two minutes with zero paid subscriptions, or deploy the full live stack (Next.js 16 web app + 24/7 Node worker + Caddy HTTPS) on AWS Lightsail.",
    sections: [
      {
        id: "local-zero-key",
        heading: "Local development (zero keys required)",
        blocks: [
          {
            type: "p",
            text: "Temper runs out of the box on a fresh clone using deterministic Solana xStocks fixtures, full OpenPineScript backtesting, the 7-Point Preflight Gate, Risk Firewall, Strategy Passports, and simulated TradingView webhooks.",
          },
          {
            type: "code",
            lang: "bash",
            filename: "One-command interactive setup (recommended)",
            code: `git clone https://github.com/deyoungjohn/temper.git
cd temper
bash scripts/setup-local.sh`,
          },
          {
            type: "p",
            text: "scripts/setup-local.sh automatically generates strong cryptographic secrets via openssl rand -hex 32, configures Solana Mainnet public RPC by default, prompts you to optionally paste your CoinGecko API key (or continue in deterministic fixture mode), installs dependencies, builds all workspaces, runs the test suite, and starts the dev server.",
          },
          {
            type: "table",
            headers: ["Route", "Purpose"],
            rows: [
              ["/", "Product overview, live 3-row CoinGecko equity marquee, interactive trust showcase"],
              ["/demo", "Zero-setup interactive Pine Terminal & 1-click 3-line patch walkthrough"],
              ["/app", "Workspace Overview hub with live bot activity & minted passport counts"],
              ["/app/terminal", "Automated Trading terminal, 1-Cycle Simulator, Policy PDA deployment & Equity Markets"],
              ["/app/terminal/[pda]", "Dedicated per-bot dashboard with DateRangePicker, volume, 24h cap & Solscan logs"],
              ["/app/backtester", "Full Pine Script IDE, 1,000-candle Bar Replay, 7-Point Preflight Gate & Presets"],
              ["/app/markets", "41 curated tokenized equities + arbitrary Solana pool search + Jupiter Auto-TWAP"],
              ["/app/firewall", "Interactive Pre-Trade Risk Firewall workbench with live SPL Memo v2 payload builder"],
              ["/passport/[id]", "Public shareable Strategy Passport with Solana Actions / Blink mirror & Memo anchor"],
              ["/docs", "GitBook-grade technical documentation & API reference"],
            ],
          },
        ],
      },
      {
        id: "environment-variables",
        heading: "Environment variables",
        blocks: [
          {
            type: "p",
            text: "All API keys and cryptographic secrets stay strictly server-side. No NEXT_PUBLIC_ market-data key exists in the codebase, enforced by tests/bootstrap.test.mjs.",
          },
          {
            type: "table",
            headers: ["Variable", "Required in Prod", "Purpose"],
            rows: [
              ["MARKET_DATA_API_KEY (or CG_PRO_API_KEY)", "Yes (Live)", "CoinGecko Pro/Analyst API key (x-cg-pro-api-key header) for live Solana OHLCV, pools, trades, and icons"],
              ["SOLANA_RPC_URL", "Yes (Live)", "Solana Mainnet (or Devnet / local Surfpool fork) JSON-RPC endpoint"],
              ["JUPITER_API_BASE_URL", "Optional", "Jupiter Swap V1 API base URL (defaults to https://api.jup.ag/swap/v1)"],
              ["EXECUTION_WALLET_SECRET_KEY", "Live Bots", "64-byte JSON array or Base64 keypair for the delegated worker fee-payer (holds gas SOL only, never user funds)"],
              ["TEMPER_ORACLE_SECRET_KEY", "Live Bots", "Ed25519 signer keypair for 135-byte CoinGecko basis attestations (defaults to execution keypair if unset)"],
              ["TEMPER_BOT_ENCRYPTION_KEY", "Yes (Prod)", "32-byte secret for AES-256-GCM encryption of uploaded .pine scripts at rest (fails closed in prod)"],
              ["GATE_PASS_SIGNING_SECRET", "Yes (Prod)", "HMAC-SHA256 secret signing 24h Gate Passes and SIWS wallet session cookies (fails closed in prod)"],
              ["TEMPER_WEBHOOK_SECRET", "Yes (Prod)", "Shared secret authenticating live TradingView Premium bar-close webhooks on POST /api/webhook/tv"],
              ["TEMPER_FIREWALL_PROGRAM_ID", "Optional", "Override Anchor program ID (defaults to Mainnet CepDtkCzjkvJxqYqU4djbYaUG3auV8gdwjAWeZWSuwL4)"],
            ],
          },
        ],
      },
      {
        id: "production-lightsail",
        heading: "Production deployment (AWS Lightsail + PM2 + Caddy)",
        blocks: [
          {
            type: "p",
            text: "In production at temper.incepture.dev, both temper-web (Next.js 16 on port 3000) and temper-worker (24/7 automated bot & WebSocket evaluator) run side-by-side under PM2 behind Caddy automatic HTTPS.",
          },
          {
            type: "code",
            lang: "bash",
            filename: "deploy/lightsail/setup-lightsail.sh",
            code: `git clone https://github.com/deyoungjohn/temper.git /opt/temper
cd /opt/temper
cp .env.example .env.local
# Populate production keys in .env.local
bash deploy/lightsail/setup-lightsail.sh`,
          },
          {
            type: "callout",
            tone: "tip",
            title: "Caddy security headers & body limit",
            text: "deploy/lightsail/Caddyfile enforces a 64 KB request body cap, strips spoofed client IP headers in favor of X-Real-IP, and uses Caddy's deferred overwrite operator (>) on all 8 security headers (strict CSP without unsafe-eval, HSTS, COOP, CORP, X-Content-Type-Options) so upstream Next.js headers are never duplicated.",
          },
        ],
      },
    ],
  },
  {
    slug: "live-addresses",
    group: "Getting Started",
    title: "Live Addresses & Equity Registry",
    subtitle:
      "Verified Solana Mainnet program deployments, protocol addresses, and the 41 curated tokenized equity pools across xStocks, Backpack Securities, and PreStocks.",
    sections: [
      {
        id: "solana-programs",
        heading: "Deployed Solana program & protocol addresses",
        blocks: [
          {
            type: "p",
            text: "Temper's Anchor Risk Firewall compiles to identical deterministic .so bytecode across localnet, Surfpool Mainnet Fork, Devnet, and Mainnet with zero hardcoded cluster mints.",
          },
          {
            type: "kv",
            items: [
              {
                label: "temper_firewall (Mainnet & Devnet)",
                value: "CepDtkCzjkvJxqYqU4djbYaUG3auV8gdwjAWeZWSuwL4",
                href: "https://solscan.io/account/CepDtkCzjkvJxqYqU4djbYaUG3auV8gdwjAWeZWSuwL4",
              },
              {
                label: "ProgramData Account (Mainnet)",
                value: "3gnDpAwVWtmfgRVk6VQYFmGn7QLPH5Cgio8z1StaUKR1",
                href: "https://solscan.io/account/3gnDpAwVWtmfgRVk6VQYFmGn7QLPH5Cgio8z1StaUKR1",
              },
              {
                label: "Upgrade Authority",
                value: "Hbe1Ro4bsyyD1mQ4nNPqKBUcgJcFFeLxt6vVDDYYZmjq",
                href: "https://solscan.io/account/Hbe1Ro4bsyyD1mQ4nNPqKBUcgJcFFeLxt6vVDDYYZmjq",
              },
              {
                label: "SPL Memo v2 Program",
                value: "MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr",
                href: "https://solscan.io/account/MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr",
              },
              {
                label: "Jupiter Swap V6 Aggregator",
                value: "JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4",
                href: "https://solscan.io/account/JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4",
              },
              {
                label: "Ed25519 Signature Verify",
                value: "Ed25519SigVerify111111111111111111111111111",
              },
              {
                label: "Funding Mint — USDC (6 decimals)",
                value: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
                href: "https://solscan.io/token/EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
              },
              {
                label: "Funding Mint — WSOL (9 decimals)",
                value: "So11111111111111111111111111111111111111112",
                href: "https://solscan.io/token/So11111111111111111111111111111111111111112",
              },
            ],
          },
        ],
      },
      {
        id: "curated-equities",
        heading: "Curated tokenized equities universe (41 pools · 43 allowlisted mints)",
        blocks: [
          {
            type: "p",
            text: "Temper maintains a verified allowlist of 41 Solana tokenized equity pools spanning three issuers — 15 xStocks (Backed/Kraken), 15 Backpack Securities, and 11 PreStocks (pre-IPO private companies such as SpaceX, OpenAI, Anthropic, Stripe) — plus USDC and WSOL as funding/settlement mints (43 allowlisted mints total).",
          },
          {
            type: "callout",
            tone: "warn",
            title: "Why Ondo tokenized stocks (*on) are excluded",
            text: "During pool discovery (FRICTION_LOG FL-002), Ondo *on tickers on Solana showed near-zero AMM depth (e.g. NVDAon/USDC at $0 liquidity and SPYon/SPYx at $12.8K TVL / $107 daily volume) because Ondo relies on offchain brokerage mint/redeem rather than Solana AMMs. Temper hard-excludes *on tickers from automated AMM execution to prevent catastrophic slippage.",
          },
          {
            type: "table",
            headers: ["Ticker", "Issuer", "DEX Pool", "Solana Pool Address (Base58)", "Global Ref"],
            rows: [
              ["NVDAx", "xStocks", "Raydium CLMM", "49iMatQtoyabsYAQc8GafVq6aeBFVDxSRH44oiatyyw6", "NVDA"],
              ["CRCLx", "xStocks", "Raydium CLMM", "GYqHjuDzTiw7i52Xv1qohDE6eJr6eSZpsrBVikGZyaFV", "CRCL"],
              ["TSLAx", "xStocks", "Raydium CLMM", "8aDaBQkTrS6HVMjyc6EZebgdiaXhLYGriDWKWWp1NpFF", "TSLA"],
              ["QQQx", "xStocks", "Raydium CLMM", "GMjGLWzvK75LPetrgAmdeXnvxc4fUuQPwJxeQqTDU1aG", "QQQ"],
              ["SPYx", "xStocks", "Raydium CLMM", "6truu3rZuiB9rKQg4VYC3Dt3QwV7DgwGqXrYUcrvnDDE", "SPY"],
              ["AAPLx", "xStocks", "Raydium CLMM", "CKwJZwm7oj3nu4653N1EpDrqXbXAYXoPFiPeEnLouF8y", "AAPL"],
              ["AMZNx", "xStocks", "Raydium CLMM", "6m5aXAve4uh6Kt4ytKyCLWNMjd8PYP5vujwNCtycrUiD", "AMZN"],
            ],
          },
          {
            type: "p",
            text: "All 41 curated pools are validated in packages/core/src/tests/multi-issuer-equities.test.ts to guarantee every entry holds a valid Base58 Solana pool address and verified Token-2022/SPL mint. Users can also search any arbitrary Solana DEX pool via CoinGecko's onchain index using GET /api/pools?query=<symbol> in the Backtester and Markets search bar.",
          },
        ],
      },
    ],
  },
];
