# Temper

**Stress-test any TradingView Pine Script on real Solana tokenized-stock liquidity — then run it 24/7 with deterministic pre-trade risk gates, CLMM depth sizing, and verifiable onchain SPL Memo v2 receipts.**

---

## Overview

Temper is a full-stack **Pine Script Execution, CLMM Liquidity Modeling & Autonomous Risk Engine** for 24/7 Solana tokenized equities (`xStocks` on Raydium CLMM):

1. **Static Pine Script Risk Linter & Zero-Rewrite Runtime (`@temper/core`):** Audits `.pine` scripts (`v1`–`v6`) for lookahead bias (`LOOKAHEAD_BIAS` hard block), repainting `request.security()`, intrabar mismatch, and unbounded risk, then executes identical transpiled JavaScript via OpenPineScript in both the Browser Web Worker and the 24/7 Node.js worker.
2. **Real Raydium CLMM Depth & Cross-Venue Basis Math:** Combines 5-tier Jupiter Quote Ladders (`$100` → `$50K`) with Solana OHLCV, trades, and sanity-checked global spot reference prices to model true slippage, measure live Solana-vs-Global basis (`basis_bps`), and Auto-TWAP or block orders during weekend/after-hours drift.
3. **7-Point Dual-Window Pre-Flight Gate + 3-Way Shadow Calibration:** Enforces a deterministic **70% Dev / 30% Unseen Holdout** split with an immutable SHA-256 `thresholds_fingerprint` before minting a 24h `GATE_PASS` bound to the exact `.pine` SHA-256. Mirrors live fills in Shadow Mode (`Pine Bar-Close` vs. `CLMM Sim` vs. `Jupiter Quote`) with automatic calibration hints.
4. **Public Strategy Passports, Solana Actions (Blinks) & Dual-Mode TradingView Webhooks:** Mints shareable `/passport/[id]` pages, serves spec-compliant Solana Actions v2.1.3 Blinks (`/api/actions/mirror/[passportId]`), and ingests live TradingView Alerts via `POST /api/webhook/tv`.

---

## Two-Mode TradingView Webhook Architecture

Temper runs from a **single codebase** in two modes so local reviewers never need a paid TradingView account, while the hosted AWS Lightsail deployment streams live TradingView Premium alerts to every visitor:

| Mode | Where It Runs | TradingView Subscription Needed? | How It Works |
| --- | --- | --- | --- |
| **Local No-Sub Mode** | Localhost (`TEMPER_WEBHOOK_SECRET` unset) | **None (Free)** | Uses deterministic Solana xStocks fixtures and built-in **Simulate Live Alert (Clean)** + **Simulate +140 bps Breach** controls in the **Shadow & Webhook** tab to test the full `POST /api/webhook/tv` → Risk Firewall → 3-Way Shadow → SPL Memo v2 pipeline. |
| **Full Live TradingView Mode** | Hosted AWS Lightsail (`temper.incepture.dev`, `TEMPER_WEBHOOK_SECRET` set) | **Covered by Host's Premium TV Plan** | Live TradingView Premium Alerts push real bar-close `POST /api/webhook/tv` webhooks into the long-lived Lightsail server. Every visitor immediately sees real live TradingView alerts streaming in the shared feed (`GET /api/webhook/tv`) without needing their own subscription, and can also fire on-demand simulated tests. |

---

## Quick Start (Local — Zero Keys or Subscriptions Required)

Temper works out of the box on a fresh clone with deterministic xStocks fixtures, offline Pine replay, Pre-Flight Gate, Risk Firewall, Passports, Blinks, and simulated webhooks:

```bash
git clone https://github.com/deyoungjohn/temper.git
cd temper
cp .env.example .env.local
npm ci
npm run clean && npm run build && npm run typecheck && npm test
npm run dev --workspace=@temper/web
```

Open `http://localhost:3000`:
- `/` — Product overview
- `/demo` — Zero-setup interactive Pine Terminal
- `/app` — Full Workspace Terminal (`Strategies`, `xStocks Markets`, `Risk Firewall`, `Passports`, `Settings`)
- `/passport/nvda-us-session-v1` — Public shareable Strategy Passport
- `/docs` — Interactive technical reference

---

## Production Deployment (AWS Lightsail)

AWS Lightsail runs both **`temper-web`** (Next.js 15 on port `3000`) and **`temper-worker`** (24/7 WebSocket + headless Pine engine) side-by-side via `pm2` behind Caddy automatic HTTPS, keeping the shared live TradingView webhook feed warm in memory across visitors.

### 1. Bootstrap Ubuntu 22.04 / 24.04 Lightsail Instance
```bash
git clone https://github.com/deyoungjohn/temper.git /opt/temper
cd /opt/temper
cp .env.example .env.local
# Edit .env.local with MARKET_DATA_API_KEY, TEMPER_WEBHOOK_SECRET, and NEXT_PUBLIC_APP_URL=https://temper.incepture.dev
bash deploy/lightsail/setup-lightsail.sh
```

### 2. Wire Your TradingView Premium Alert
1. Open the **Shadow & Webhook** tab in `/app` and click **Copy JSON**.
2. In TradingView Alerts, enable **Webhook URL** and set it to `https://temper.incepture.dev/api/webhook/tv`.
3. Paste the copied JSON into **Message** and include `"secret": "<your TEMPER_WEBHOOK_SECRET>"`.
4. Every bar-close alert now flows into the live server feed (`GET /api/webhook/tv`) and is immediately visible to all visitors.

### 3. Verify Production Health
```bash
curl -s https://temper.incepture.dev/api/health
curl -s https://temper.incepture.dev/api/webhook/tv
```

---

## How CoinGecko Pro API (Solana Onchain Telemetry) Is Used

All market-data requests execute strictly server-side via the **CoinGecko Pro API** (`https://pro-api.coingecko.com/api/v3` with `x-cg-pro-api-key`, or Demo API with `https://api.coingecko.com/api/v3` and `x-cg-demo-api-key`) inside `packages/core/src/market-data/client.ts` (`MARKET_DATA_API_KEY` / `CG_PRO_API_KEY` is never exposed to browser bundles, verified in CI):

- **Pool OHLCV (`15m`, `1h`, `1d`):** Cached 60s server-side; powers both Lightweight Charts v5 rendering and the 70% Dev / 30% Unseen Holdout replay.
- **Cross-Venue Basis (`basis_bps`):** Compares live Raydium CLMM pool mid-price against official **Pyth Hermes** US equity oracle feeds (with onchain token-price fallback, ratio-guarded `0.5–2.0`) to enforce the `±75 bps` Risk Firewall cap.
- **Onchain Solana Pool Search & Verified Registry:** Exposes live Solana pool search via Liquid Glass Search (plus raw base58 pool address paste) alongside 10 verified Raydium CLMM xStocks pools (`NVDAx`, `CRCLx`, `TSLAx`, `QQQx`, `SPYx`, `METAx`, `COINx`, `MSTRx`, `AMZNx`, `AAPLx`), hard-excluding illiquid Ondo tokenized wrappers (e.g. `NVDAon`) and `/liquidity_events`.
- **Attribution:** Every chart, market table, and public Strategy Passport displays visible **"Solana Onchain Telemetry"** attribution.

---

## How Solana Is Used

- **Zero Custom Anchor Programs:** Temper composes battle-tested Solana mainnet primitives without introducing custom smart-contract custody risk.
- **Raydium CLMM + Jupiter Swap V1 API:** Fetches live 5-tier depth ladders (`$100` → `$50K`), computes Auto-TWAP slicing above `50 bps` impact, and builds real binary serialized Solana `VersionedTransaction`s with Address Lookup Table resolution.
- **SPL Memo v2 Onchain Receipts (`MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr`):** Attaches a compact UTF-8 JSON receipt (`≤ 566 bytes`) binding `pool`, `.pine` `sha`, `gate_pass_id`, `thresholds_fp`, `signal_px`, `sim_px`, `jup_px`, `drag_bps`, `basis_bps`, and `mode` directly to every swap transaction for independent verification on Solscan.
- **Solana Actions / Blinks (`v2.1.3`):** `GET`/`POST`/`OPTIONS /api/actions/mirror/[passportId]` exposes CORS-compliant Blink metadata and unsigned non-custodial mirror transactions gated by the `±75 bps` Risk Firewall.
- **Scoped Policy Wallet (`Auto`) & Wallet Adapter (`Ask`):** Supports bounded automated execution via a dedicated small-balance keypair or interactive non-custodial approval.

---

## Enforced-by-Code vs. Measured

| Control | How It Works | Enforced By |
| --- | --- | --- |
| Static `LOOKAHEAD_BIAS` block | Pre-Flight Gate rejects scripts with `barmerge.lookahead_on` | Code (always) |
| Valid `GATE_PASS` bound to `.pine` SHA-256 (24h TTL) | Worker, webhook handler & Blink route refuse execution on missing/expired/mismatched pass | Code (always) |
| Pool liquidity floor (`$250K`), max notional, daily kill-switch | Checked live against pool reserves & ledger before building Jupiter tx | Code (always) |
| Basis spread cap (`±75 bps`) & `slippageBps` + Auto-TWAP | Refuses or splits tx when live Jupiter/basis drift exceeds cap; logs to Blocked Audit Log | Code (always) |
| Dev vs. Unseen Holdout split + locked thresholds fingerprint | Prevents curve-fitting or moving pass criteria after inspection | Code (always) |
| 3-Way Execution Reality Check & Shadow calibration (`bps`) | Measures Pine bar-close vs. CLMM sim vs. live Jupiter fill post-trade | Measured & logged |
| Future strategy profitability | Operational `PASS` proves risk & execution integrity, **not** future returns | Explicitly out of scope |

---

## API Reference

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/api/health` | Service health, webhook mode (`LIVE_TRADINGVIEW` vs. `LOCAL_NO_SUB`), telemetry mode |
| `GET` | `/api/pools` | 10 verified Raydium CLMM xStocks pools + `?query=` live Solana pool search |
| `GET` | `/api/pools/[address]/ohlcv` | Normalized OHLCV bars (`15m` / `1h` / `1d`) with fixture fallback |
| `GET` | `/api/pools/[address]/basis` | Live Solana-vs-Global basis spread (`basis_bps`) |
| `GET` | `/api/pools/[address]/depth` | 5-tier CLMM depth ladder (`$100` → `$50K`) & Auto-TWAP plan |
| `POST` | `/api/gate/evaluate` | 7-Point Dual-Window Pre-Flight Gate & 24h `GATE_PASS` minting |
| `POST` | `/api/firewall/check` | Pre-Trade Risk Firewall evaluation & SPL Memo v2 payload builder |
| `GET / POST` | `/api/webhook/tv` | Live shared TradingView webhook feed (`GET`) & alert intake/simulator (`POST`) |
| `GET / POST` | `/api/passports` | List or mint public Strategy Passports |
| `GET` | `/api/passports/[id]` | Fetch single Strategy Passport JSON |
| `POST` | `/api/passports/[id]/anchor` | Record a confirmed Solana SPL Memo v2 anchor signature on a Strategy Passport |
| `GET / POST` | `/api/actions/mirror/[passportId]` | Spec-compliant Solana Actions / Blinks v2.1.3 mirror endpoint |
