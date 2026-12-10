#!/usr/bin/env bash
set -euo pipefail

# Idempotent AWS Lightsail (Ubuntu 22.04 / 24.04) bootstrap script for Temper
# Runs both apps/web (Next.js 15) and apps/worker (24/7 Pine + Risk Firewall worker) via pm2 behind Caddy HTTPS.

APP_DIR="${APP_DIR:-/opt/temper}"
REPO_URL="${REPO_URL:-https://github.com/deyoungjohn/temper.git}"
BRANCH="${BRANCH:-main}"

echo "==> [1/6] Installing Node.js 20, pm2, and Caddy"
if ! command -v node >/dev/null 2>&1; then
  curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
  sudo apt-get install -y nodejs
fi
if ! command -v pm2 >/dev/null 2>&1; then
  sudo npm install -g pm2
fi
if ! command -v caddy >/dev/null 2>&1; then
  sudo apt-get install -y debian-keyring debian-archive-keyring apt-transport-https curl
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | sudo gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' | sudo tee /etc/apt/sources.list.d/caddy-stable.list >/dev/null
  sudo apt-get update && sudo apt-get install -y caddy
fi

echo "==> [2/6] Syncing repository at ${APP_DIR}"
if [ ! -d "${APP_DIR}/.git" ]; then
  sudo mkdir -p "${APP_DIR}"
  sudo chown -R "$USER:$USER" "${APP_DIR}"
  git clone --branch "${BRANCH}" "${REPO_URL}" "${APP_DIR}"
else
  cd "${APP_DIR}"
  git fetch origin "${BRANCH}"
  git checkout "${BRANCH}"
  git pull --ff-only origin "${BRANCH}"
fi

cd "${APP_DIR}"

echo "==> [3/6] Checking environment file (.env.local)"
if [ ! -f ".env.local" ]; then
  cp .env.example .env.local
  echo "Created .env.local from .env.example — fill in MARKET_DATA_API_KEY and TEMPER_WEBHOOK_SECRET before live traffic."
fi

echo "==> [4/6] Installing dependencies and building workspaces"
npm ci
npm run build

echo "==> [5/6] Starting temper-web and temper-worker via pm2"
set -a
# shellcheck disable=SC1091
source .env.local
set +a
pm2 startOrReload deploy/lightsail/ecosystem.config.cjs --update-env
pm2 save

echo "==> [6/6] Installing Caddyfile for temper.incepture.dev"
sudo cp deploy/lightsail/Caddyfile /etc/caddy/Caddyfile
sudo caddy validate --config /etc/caddy/Caddyfile
sudo systemctl reload caddy

echo "Done! Verify health: curl -s https://temper.incepture.dev/api/health"
