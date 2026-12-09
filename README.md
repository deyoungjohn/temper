# Temper

**Stress-test any TradingView Pine Script on real Solana tokenized-stock liquidity — then run it 24/7 with autonomous risk gates, CLMM depth sizing, and verifiable onchain fill receipts.**

*Built for **Long Tail: a CoinGecko API Hackathon on Solana** — Trading & Financial Markets with CoinGecko Data.*  
*Data by CoinGecko API.*

---

## Overview

Temper is a full-stack **Pine Script Execution, CLMM Liquidity Modeling & Autonomous Trading Engine** for 24/7 Solana tokenized equities (`xStocks` on Raydium CLMM):

1. **Zero-Rewrite Pine Script Runtime + Static Risk Linter:** Audits `.pine` scripts for lookahead/repainting bugs before execution and runs identical transpiled JS via OpenPineScript in both browser replay and the 24/7 execution worker.
2. **Real Raydium CLMM Depth & Cross-Venue Basis Math:** Combines live Jupiter Quote Ladders (`$100` → `$50K`) with CoinGecko Solana OHLCV, trades, and global spot reference prices to model true slippage, measure live Solana-vs-Global basis (`basis_bps`), and auto-TWAP or block orders during weekend/after-hours drift.
3. **Dual-Window Pre-Flight Gate + Live Shadow Calibration:** Enforces a deterministic 70% Dev / 30% Unseen Holdout Gate with a SHA-256 locked thresholds fingerprint before live capital unlocks, then mirrors live swaps in Shadow Mode for 3-way `bps` divergence calibration.
4. **Verifiable Strategy Passports + Solana Blinks:** Mints shareable Strategy Passports linking `.pine` SHA-256, CoinGecko candle window hashes, Holdout Gate passes, and Solscan Memo receipts.

## Enforced-by-Code vs. Measured

| Control | How It Works | Enforced By |
| --- | --- | --- |
| Static `LOOKAHEAD_BIAS` block | Pre-Flight Gate rejects scripts with `lookahead_on` | Code (always) |
| Valid `GATE_PASS` bound to `.pine` SHA-256 (24h TTL) | Worker & swap builder refuse execution on missing/expired/mismatched pass | Code (always) |
| Pool liquidity floor, max notional, daily kill-switch | Checked live against CoinGecko reserves & ledger before building Jupiter tx | Code (always) |
| Basis spread cap (`max_basis_bps`) & `slippageBps` + Auto-TWAP | Refuses or splits tx when live Jupiter/CoinGecko drift exceeds cap; logs to Blocked Audit Log | Code (always) |
| Dev vs. Unseen Holdout split + locked thresholds fingerprint | Prevents curve-fitting or moving pass criteria after inspection | Code (always) |
| 3-Way Execution Reality Check & Shadow calibration (`bps`) | Measures Pine bar-close vs. CLMM sim vs. live Jupiter fill post-trade | Measured & logged |
| Future strategy profitability | Operational `PASS` proves risk & execution integrity, **not** future returns | Explicitly out of scope |

## Local Development

```bash
cp .env.example .env.local
npm run clean && npm run build && npm run typecheck && npm test
```

*(Phase 0 bootstrap — application modules, CoinGecko data layer, Pine engine, and 24/7 worker land in Phases 1–5.)*

---

**Data by CoinGecko API**
