# Pine Script Stress-Test Corpus — Attribution & Licenses

This directory bundles **53 unmodified, open-source TradingView Pine Script® strategy files** (`22 v4`, `29 v5`, `1 v6`, `1 unspecified`) used to empirically stress-test Temper's static risk linter, OpenPineScript runtime, 7-Point Preflight Gate, and 1-click session/volume patcher on live Solana tokenized equity pools (`NVDAx / USDC` and `TSLAx / USDC`).

All scripts remain the intellectual property of their respective authors and are included strictly for reproducible verification and benchmarking under their original open-source terms.

## Upstream Sources & Authors

| Directory | Files | Upstream Repository | Author / Attribution |
| --- | --- | --- | --- |
| `alorse/` | 48 `.pine` strategies | [`Alorse/pinescript-strategies`](https://github.com/Alorse/pinescript-strategies) | Alorse & TradingView community contributors (`kodify`, `Bunghole`, `Lupown`, `YT-Trade Pro`, etc., credited inside each file header) |
| `xsodus/` | 4 `.pine` strategies | [`xsodus/tradingview-strategies`](https://github.com/xsodus/tradingview-strategies) | `© xsodus` and `© capissimo` (MIT License) |
| `handiko/` | 1 `.pine` strategy | [`handiko/RSI-2-Stock-Trading-Strategy-Pinescript`](https://github.com/handiko/RSI-2-Stock-Trading-Strategy-Pinescript) | `handiko` (classic Larry Connors RSI-2 equity mean-reversion implementation) |

## Reproducing the Benchmark Locally

```bash
npm run build --workspace=@temper/core
node benchmarks/run-stress-test.mjs
```

The script replays all 53 `.pine` files through `@temper/core` (`lintPineScript` → `runPineBacktest` → `evaluatePreFlightGate` → `applySessionVolumeFilterDiff`) using live CoinGecko OHLCV bars (if `MARKET_DATA_API_KEY` is set) or Temper's deterministic `NVDAx` fixture bars (zero keys required).
