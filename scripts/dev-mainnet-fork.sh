#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."

KEYPAIR_PATH="${SOLANA_KEYPAIR_PATH:-$HOME/.config/solana/devnet-deployer.json}"
if [ ! -f "$KEYPAIR_PATH" ]; then
  KEYPAIR_PATH="$HOME/.config/solana/id.json"
fi
if [ ! -f "$KEYPAIR_PATH" ]; then
  echo "No Solana keypair found. Set SOLANA_KEYPAIR_PATH." >&2
  exit 1
fi

npm --workspace=@temper/core run build

SOLANA_RPC_URL="${SOLANA_RPC_URL:-http://127.0.0.1:8899}" \
TEMPER_LIVE_EXECUTION="true" \
EXECUTION_WALLET_SECRET_KEY="$(cat "$KEYPAIR_PATH")" \
TEMPER_ORACLE_SECRET_KEY="$(cat "$KEYPAIR_PATH")" \
TEMPER_FIREWALL_PROGRAM_ID="CepDtkCzjkvJxqYqU4djbYaUG3auV8gdwjAWeZWSuwL4" \
NEXT_PUBLIC_TEMPER_FIREWALL_PROGRAM_ID="CepDtkCzjkvJxqYqU4djbYaUG3auV8gdwjAWeZWSuwL4" \
npm --workspace=@temper/web run dev
