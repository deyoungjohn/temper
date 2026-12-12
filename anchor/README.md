# Temper Onchain Risk Firewall (`temper_firewall`)

Lean Solana Anchor program enforcing per-trader non-custodial trading policies for **both `SOL (WSOL) → <equity>` and `USDC → <equity>`** swaps with signed CoinGecko Ed25519 price attestations (zero external oracle dependency).

## Enforced Onchain Rules (Policy PDA)
- **Allowlisted Funding Mints:** `USDC` and `WSOL` (configurable per policy; zero hardcoded cluster mints).
- **Allowlisted Equity Mints:** Up to 8 tokenized equity mints (`NVDAx`, `TSLAx`, `SPYx`, `QQQx`, `SPCX`, `OPENAI`, etc.).
- **Per-Order & 24h Daily USD Spend Caps:** Converts both `USDC` (6 decimals) and `WSOL` (9 decimals) into micro-USD via signed CoinGecko attestation.
- **Basis Spread Cap (±75 bps default):** Verifies implied execution price vs. signed CoinGecko reference price atomically via native Solana `Ed25519SigVerify`.
- **Pine Script SHA-256 Binding:** Rejects any execution whose `.pine` hash does not match the trader's approved Preflight Gate hash.
- **1-Click Emergency Revoke & Rent Reclaim:** Owner can pause/revoke instantly or close the Policy PDA to reclaim rent.

## Localnet / Mainnet Fork / Devnet / Mainnet Workflow

```bash
cd anchor
npm install

# 1. Sync your local program keypair ID and compile bytecode (.so)
anchor build
anchor keys sync
anchor build

# 2. Run full test suite (USDC->NVDAx, SOL->NVDAx, basis breach, unlisted mint, revoke/close)
anchor test

# 3. Battle-test on a local Solana Mainnet Fork (free SOL + real Mainnet USDC/NVDAx/Jupiter state)
# Using Surfpool:
#   surfpool start
#   anchor test --skip-local-validator

# 4. Deploy the EXACT same .so bytecode to Devnet (free) or Mainnet (~1.4 SOL refundable rent)
anchor deploy --provider.cluster devnet
# When ready for Mainnet:
anchor deploy --provider.cluster mainnet
```
