# Temper

**Stress-test any TradingView Pine Script on real Solana tokenized-stock liquidity — then run it 24/7 with deterministic pre-trade risk gates, live Jupiter Swap V1 depth sizing, and a non-custodial Solana Mainnet Anchor Risk Firewall.**

| Resource | Link |
| --- | --- |
| **Live Production App** | [temper.incepture.dev](https://temper.incepture.dev) |
| **Live Onchain Proof (HTML & JSON)** | [temper.incepture.dev/stats](https://temper.incepture.dev/stats) · [`/stats.json`](https://temper.incepture.dev/stats.json) · [`/api/stats`](https://temper.incepture.dev/api/stats) |
| **Interactive Zero-Setup Demo** | [temper.incepture.dev/demo](https://temper.incepture.dev/demo) |
| **GitBook-Grade Technical Docs** | [temper.incepture.dev/docs](https://temper.incepture.dev/docs) |
| **Mainnet Anchor Program (`temper_firewall`)** | [`CepDtkCzjkvJxqYqU4djbYaUG3auV8gdwjAWeZWSuwL4`](https://solscan.io/account/CepDtkCzjkvJxqYqU4djbYaUG3auV8gdwjAWeZWSuwL4) |

> *Built from scratch from December 8, 2026 onwards. **0% protocol fees** — Temper takes no swap fees, no platform markup, and no subscription fees (users pay only Solana network gas, refundable PDA rent, and underlying DEX pool fees). Market data powered by [CoinGecko API](https://www.coingecko.com/en/api).*

---

## Why Temper Exists

TradingView serves **100M+ traders and investors worldwide** ([tradingview.com/about](https://www.tradingview.com/about/)) and hosts **150,000+ community-published Pine Script® indicators, strategies, and libraries** (~50% open-source). As US equities migrate onto 24/7 Solana tokenized pools (`xStocks`, `Backpack Securities`, and `PreStocks`), stock traders don't need to rewrite their Pine Script strategies from scratch — they need a way to stress-test them against **real Solana CLMM depth, weekend/after-hours basis drift, and lookahead traps** before capital moves, and enforce hard risk caps **onchain** when they go live.

---

## Live Solana Mainnet Proof

Temper is not a slide deck or a local simulation. **At the time of submission (December 15, 2026)**, Temper's deployed Solana Mainnet Anchor Risk Firewall had executed **91 confirmed Mainnet transactions (`0` failed)**, **70 guarded live equity swaps**, and **15 deployed `PolicyAccount` PDAs** across 2 independent trader wallets.

> **Note on live figures:** The counts and tables below reflect the exact onchain snapshot at the time of submission and are bound to increase as live bots continue executing on Solana Mainnet. **[temper.incepture.dev/stats](https://temper.incepture.dev/stats)** (and machine-readable JSON at **[`/stats.json`](https://temper.incepture.dev/stats.json)** / **[`/api/stats`](https://temper.incepture.dev/api/stats)**) is the **canonical, dynamically updated source** of all real Temper transactions and onchain metrics.

### Deployed Solana Mainnet Program
* **Anchor Program (`temper_firewall`):** [`CepDtkCzjkvJxqYqU4djbYaUG3auV8gdwjAWeZWSuwL4`](https://solscan.io/account/CepDtkCzjkvJxqYqU4djbYaUG3auV8gdwjAWeZWSuwL4) (live on both Mainnet & Devnet)
* **ProgramData Account:** [`3gnDpAwVWtmfgRVk6VQYFmGn7QLPH5Cgio8z1StaUKR1`](https://solscan.io/account/3gnDpAwVWtmfgRVk6VQYFmGn7QLPH5Cgio8z1StaUKR1) (`185,344` bytes)
* **Upgrade Authority:** [`Hbe1Ro4bsyyD1mQ4nNPqKBUcgJcFFeLxt6vVDDYYZmjq`](https://solscan.io/account/Hbe1Ro4bsyyD1mQ4nNPqKBUcgJcFFeLxt6vVDDYYZmjq)

### Deployed `PolicyAccount` PDAs on Solana Mainnet (15 Total · 70 Guarded Swaps)

| # | Policy PDA (Solscan) | Owner | Per-Order / 24h Cap | Basis Cap | Executions | Status |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | [`HXvg2KoD…PihcD`](https://solscan.io/account/HXvg2KoDS5ys9BnFZvJwPtdPTgG6GBPixRMa4BdPihcD) | `9T3y4oaQ…` | `$0.75 / $4.00` | `±75 bps` | **8** | Active |
| 2 | [`aJKaWrvu…JEaW`](https://solscan.io/account/aJKaWrvubjJ59iJXPoZwTM1wAGaaz7RshwHKU87JEaW) | `9T3y4oaQ…` | `$1.50 / $6.00` | `±75 bps` | **7** | Active |
| 3 | [`7zQK2EYg…yStWg`](https://solscan.io/account/7zQK2EYgSEmCZQuuYtW6SUWFjX223A7yFtmCGrSyStWg) | `BKWzyizM…` | `$1.50 / $6.00` | `±75 bps` | **6** | Active |
| 4 | [`BV8uXXxp…LAev`](https://solscan.io/account/BV8uXXxpBuAAJKuym3mbRUaFaYb54JFkEvzLXzVeLAev) | `BKWzyizM…` | `$1.50 / $6.00` | `±75 bps` | **6** | Active |
| 5 | [`FRi1mtvF…H6zr`](https://solscan.io/account/FRi1mtvFs6hztpCotLTNrRCSxAi9692MRnqytSNjH6zr) | `BKWzyizM…` | `$1.50 / $6.00` | `±75 bps` | **6** | Active |
| 6 | [`FmFJ8dC1…rvTwf`](https://solscan.io/account/FmFJ8dC1s6DwAKjY7t835x43um9sRcTk94ngU5nrvTwf) | `BKWzyizM…` | `$1.50 / $6.00` | `±75 bps` | **6** | Active |
| 7 | [`H6PFtEoS…gLz5`](https://solscan.io/account/H6PFtEoSeicd4qhqFh4nKmVNgasE16Vu3Mqm3qKYgLz5) | `BKWzyizM…` | `$1.50 / $6.00` | `±75 bps` | **6** | Active |
| 8 | [`HJ8t1wMT…Wxsqc`](https://solscan.io/account/HJ8t1wMTdKuaJFhkhni3XNxxWEuaemmHs6YGh8bWxsqc) | `BKWzyizM…` | `$1.50 / $6.00` | `±75 bps` | **6** | Active |
| 9 | [`HjJyiJ62…rvsX`](https://solscan.io/account/HjJyiJ62v7f3h5ezFf4UGTjZmQhj9cCQX32j9svKrvsX) | `9T3y4oaQ…` | `$1.50 / $6.00` | `±75 bps` | **6** | Active |
| 10 | [`FdnyrhGx…UAe3`](https://solscan.io/account/FdnyrhGxeVrKbmHbJHdZQux1VHoyUm82dr4NRBiZUAe3) | `BKWzyizM…` | `$1.50 / $5.00` | `±150 bps` | **5** | Active |
| 11 | [`6YsrV74E…Y39D`](https://solscan.io/account/6YsrV74EECpJfd4SK1HjANbHySxtbTfW9ACo1sFPY39D) | `9T3y4oaQ…` | `$0.75 / $2.00` | `±75 bps` | **4** | Active |
| 12 | [`DxXa1F18…saPt`](https://solscan.io/account/DxXa1F18YoPdnNoBmoxcKVinsJprFKEbT4fdTWDjsaPt) | `9T3y4oaQ…` | `$0.75 / $2.00` | `±75 bps` | **4** | Active |
| 13 | [`AvgPxa6V…YfXq`](https://solscan.io/account/AvgPxa6VE9vziTk6RwgFVUNNjr8GtfQnDGMQauLNYfXq) | `9T3y4oaQ…` | `$0.75 / $0.00` | `±75 bps` | 0 | Revoked |
| 14 | [`FCwCipFB…SdcSQ`](https://solscan.io/account/FCwCipFBkAbTe5vCWMNQet66Z9A3m5yNSV3iksgSdcSQ) | `9T3y4oaQ…` | `$0.75 / $0.00` | `±75 bps` | 0 | Revoked |
| 15 | [`HnvPaThW…UiXe`](https://solscan.io/account/HnvPaThWTN5E72zASVLKHQ98L2dYSuiAZnLP5xYYUiXe) | `9T3y4oaQ…` | `$0.75 / $0.00` | `±75 bps` | 0 | Revoked |

### Sample Verified Mainnet Transactions (Full Live Ledger at [`/stats`](https://temper.incepture.dev/stats))
* [`2n2nrT1k…1FBu`](https://solscan.io/tx/2n2nrT1k97n1vdJLhK9JeKJKXZjypex1KUxfWm17VeLQkhERQEBA8sE63DS1BSzmDcayKvhRZREVDze5KfsE1FBu) (Slot `481,880,528` · Confirmed)
* [`4jbmRrVR…pYoq`](https://solscan.io/tx/4jbmRrVRZba3rhVd9AwMu1vF5a3GFZeWsESTG38raA6BUrXnCNakpEKwQpGiFo5m56LcRFHCFxjs4ZePVoxEpYoq) (Slot `481,879,947` · Confirmed)
* [`43c9uQt3…Ff7m`](https://solscan.io/tx/43c9uQt3UyS45JYLHEY9VQKMSP4gZyDJYEcn1S36AS99VmCkDCLxTQxJ4ftmXjVyPkzfVzNED8yaGhTbgC8eFf7m) (Slot `481,879,392` · Confirmed)
* [`CFx2Zjz1…je55`](https://solscan.io/tx/CFx2Zjz1EHtzqTXzwZm8cM2pSpc4K9axkADKVP4T8QS7SvEEgJAhfd4bfGK6MFPfmMv8V4cmk9JLhuvXFMNje55) (Slot `481,878,828` · Confirmed)
* [`3DKHoBTj…Pz2K6`](https://solscan.io/tx/3DKHoBTjnWcwGSYC1TN7hgMjJx3VXxnFeZy4Hfzx5NY1qfBh44m3EqRr6dXAtZaExk6gtb1Sen88vo8RwFRPz2K6) (Slot `480,713,773` · Mainnet Anchor Program Deploy)

---

## Product Screenshots

| Overview & Live Mainnet Execution Ledger | Bot Dashboard (`METAx`) & Onchain Spend Cap Firewall |
| --- | --- |
| ![Temper Overview & Live Executed Transactions](docs/screenshots/01-overview-executions.png) | ![METAx Live Bot Dashboard & Daily Spend Cap Block](docs/screenshots/02-bot-dashboard-firewall.png) |

| 1-Cycle Dry-Run Simulator (`SPCXx` · Live Jupiter V1) | Two-Way `SELL` Bot (`GOOGLx → USDC`) & Spend Cap |
| --- | --- |
| ![1-Cycle Dry-Run Simulator Canvas](docs/screenshots/03-cycle-simulator.png) | ![GOOGLx Live Sell Bot Dashboard & Spend Cap Block](docs/screenshots/04-sell-bot-dashboard.png) |

---

## 53-Strategy Real-World Pine Script Stress-Test Benchmark

We stress-tested Temper's `@temper/core` pipeline (`lintPineScript` → `runPineBacktest` → `evaluatePreFlightGate` → 1-click `suggestedPatch`) against **53 unmodified open-source `.pine` strategies** bundled directly in [`benchmarks/pine-corpus/`](benchmarks/pine-corpus/ATTRIBUTION.md) with full attribution to their original authors (`Alorse/pinescript-strategies`, `xsodus/tradingview-strategies` / `© xsodus` & `© capissimo`, and `handiko/RSI-2-Stock-Trading-Strategy-Pinescript` — spanning 22 `v4`, 29 `v5`, 1 `v6`, 1 unspecified) on **500 live CoinGecko `1h` bars** (`2026-11-22 → 2026-12-13`, 3 full weekends) across `NVDAx / USDC` and `TSLAx / USDC`. Reproduce locally anytime with `node benchmarks/run-stress-test.mjs`:

| Benchmark Metric | Result | Detail |
| --- | --- | --- |
| **Real `.pine` strategies tested** | **53** | 22 `v4`, 29 `v5`, 1 `v6`, 1 unspecified |
| **Zero-rewrite compile & run rate** | **52 / 53 (98.1%)** | **0 uncaught crashes**; only 1 boilerplate file (`StratBase.pine`) had a syntax error |
| **Strategies generating live trades** | **39 / 52 (75.0%)** | Replayed on live CoinGecko `NVDAx / USDC` `1h` candles |
| **Static Linter catches** | **2 hard blocks · 11 warnings** | 6 `LOOKAHEAD_BIAS` errors (incl. `Javo v1 [Repaint].pine`), 13 `REPAINTING_SECURITY`, 3 `UNBOUNDED_RISK` |
| **7-Point Preflight Gate (`NVDAx` `1h`)** | **45 / 52 FAIL (86.5%)** · 7 PASS | Top fails: `0` holdout trades (27), `>25%` closed-market entries (17), `>75 bps` slippage (7), lookahead (2) |
| **7-Point Preflight Gate (`TSLAx` `1h`)** | **50 / 52 FAIL (96.2%)** · 2 PASS | Even stricter failure rate on thinner off-hours `TSLAx` CLMM depth |
| **1-Click Session/Volume Patch** | **14 offered · 2 flipped `FAIL → PASS`** | Flipped `xsodus-logistic-regression.pine` (ML) and `EMA Moving away Strategy [Alorse].pine` to `PASS` |

---

## How CoinGecko API Is Used

All market-data requests execute strictly server-side via the **CoinGecko Pro / Analyst API** (`https://pro-api.coingecko.com/api/v3` with `x-cg-pro-api-key`) inside `packages/core/src/market-data/client.ts` (`MARKET_DATA_API_KEY` is never exposed to browser bundles, verified in CI):

* **Up to 1,000 Solana DEX OHLCV Bars per Call (`GET /onchain/networks/solana/pools/{pool}/ohlcv/{timeframe}`):** Powers the `5m`, `15m`, `1h`, and `1d` candlestick backtester, TradingView-style Bar Replay, chronological 70/30 Preflight Gate, and 24/7 bot evaluation loop (60s server cache).
* **Live Pool TVL, Volume & Trades (`GET /onchain/networks/solana/pools/{pool}` & `/trades`):** Hydrates live liquidity and 24h volume across all **41 curated tokenized equity pools** (`15 xStocks · 15 Backpack Securities · 11 PreStocks`) and enforces the `$250K` pool liquidity floor.
* **Arbitrary Solana Pool Discovery (`GET /onchain/search/pools?network=solana`):** Lets traders search and stress-test Pine scripts against *any* Solana DEX pool (Orca, Meteora, Raydium, etc.) while hard-excluding illiquid Ondo `*on` wrappers.
* **Cross-Venue Basis & Onchain Oracle Attestations:** Compares live CoinGecko Solana pool spot prices against CoinGecko cross-venue global reference prices to compute live `basisBps`, then signs canonical **135-byte Ed25519 CoinGecko price attestations** verified onchain by `temper_firewall` before every live swap (zero external oracle dependency).
* **Permanent Equity Icon Cache (`GET /api/pools/icon/[mint]`):** Fetches and permanently caches token imagery under `public/equities/` with immutable 1-year browser caching.

---

## How Solana Is Used

1. **Non-Custodial Onchain Anchor Risk Firewall (`temper_firewall`, [`CepDtkCzjkvJxqYqU4djbYaUG3auV8gdwjAWeZWSuwL4`](https://solscan.io/account/CepDtkCzjkvJxqYqU4djbYaUG3auV8gdwjAWeZWSuwL4)):**
   * 975-line Rust Anchor program deployed on Solana Mainnet & Devnet.
   * Per-trader `PolicyAccount` PDAs (`["temper_policy", owner, policy_id]`) enforce allowlisted funding mints (`USDC`, `WSOL`), allowlisted tokenized equity mints, per-order & 24h UTC daily USD spend caps, `.pine` SHA-256 binding, and 1-click owner `revoke_policy` / `close_policy` rent reclaim.
   * Verifies 135-byte `TEMPER_ATT_V1::` Ed25519 CoinGecko price attestations via Solana's native `Ed25519SigVerify` precompile and `Sysvar1nstructions`.
2. **Atomic PDA-Delegated Jupiter `SharedAccountsRoute` V1 CPI & Token-2022:**
   * User funds stay in their own wallet ATAs; SPL / Token-2022 `Approve` delegates strictly to `policyPda` (never the worker EOA).
   * `execute_guarded_swap` invokes Jupiter Swap V6 via `invoke_signed` through CPI-safe standard AMMs (`Whirlpool`, `Raydium CLMM`, `Meteora DLMM`, `Raydium`, `Orca V2`, `Raydium CP`) and asserts strict post-swap SPL/Token-2022 balance invariants (`0 < spent <= input_amount` and `received >= min_output_amount`)—all fitting under Solana's 1,232-byte transaction limit.
3. **SPL Memo v2 Onchain Receipts (`MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr`):**
   * Compact UTF-8 JSON receipts (`≤ 566 bytes`) binding pool, `.pine` SHA-256, Gate Pass ID, threshold fingerprint, and 3-way execution prices directly to transactions for Solscan verification.
4. **Solana Wallet Standard, SIWS Auth & Solana Actions / Blinks v2.1.3:**
   * Wallet Standard discovery (`Phantom`, `Solflare`, `Backpack`), Sign-In With Solana (SIWS) Ed25519 session auth (`/api/auth/*`), and spec-compliant `GET/POST /api/actions/mirror/[passportId]` returning real serialized unsigned `VersionedTransaction`s.

---

## Quick Start (One-Command Local Setup)

Run the interactive setup script to reproduce Temper locally in one step. It automatically generates all required secrets via `openssl rand -hex 32` into `.env.local`, defaults to Solana Mainnet public RPC (`https://api.mainnet-beta.solana.com`), pauses to let you paste an optional CoinGecko API key (or press Enter to continue in deterministic offline fixture mode), installs dependencies, builds, runs tests, and launches the app:

```bash
git clone https://github.com/deyoungjohn/temper.git
cd temper
bash scripts/setup-local.sh
```

Or run the manual steps directly:

```bash
cp .env.example .env.local
npm ci
npm run clean && npm run build && npm run typecheck && npm test
npm run dev --workspace=@temper/web
```

Open `http://localhost:3000`:
* `/` — Product overview, CoinGecko-cached equity marquee & interactive trust showcase
* `/demo` — Zero-setup interactive Pine Terminal & 1-click 3-line patch walkthrough
* `/stats` — Live Solana Mainnet onchain proof (`91` confirmed txs, `15` Policy PDAs, `/stats.json`)
* `/docs` — Full 15-page GitBook-grade technical documentation & 22-endpoint API reference
* `/app` — Full Workspace (`Terminal`, `Backtester`, `Equity Markets`, `Risk Firewall`, `Settings`)

### Production Deployment (AWS Lightsail + PM2 + Caddy)
```bash
git clone https://github.com/deyoungjohn/temper.git /opt/temper
cd /opt/temper
cp .env.example .env.local
# Set MARKET_DATA_API_KEY, SOLANA_RPC_URL, TEMPER_BOT_ENCRYPTION_KEY, GATE_PASS_SIGNING_SECRET, TEMPER_WEBHOOK_SECRET
bash deploy/lightsail/setup-lightsail.sh
```

---

## Full Documentation

For deep architectural specs, Anchor PDA byte layouts, 12 production engineering war stories, security audit remediation (`F-01`–`F-12`), and all 22 HTTP endpoints, visit **[temper.incepture.dev/docs](https://temper.incepture.dev/docs)**.
