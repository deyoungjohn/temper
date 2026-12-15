import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();

function readRepoFile(relPath) {
  return fs.readFileSync(path.join(root, relPath), "utf8");
}

test("F-01: /api/bots routes enforce authentication, ownership checks, and rate limiting", () => {
  const botsIndex = readRepoFile("apps/web/src/app/api/bots/route.ts");
  const botsById = readRepoFile("apps/web/src/app/api/bots/[id]/route.ts");
  const botsTick = readRepoFile("apps/web/src/app/api/bots/[id]/tick/route.ts");

  for (const [label, src] of [
    ["/api/bots", botsIndex],
    ["/api/bots/[id]", botsById],
    ["/api/bots/[id]/tick", botsTick],
  ]) {
    assert.match(
      src,
      /requireWalletSession|getServerSession|verifySession/i,
      `${label} must verify an authenticated wallet session`
    );
    assert.match(
      src,
      /checkRateLimit/,
      `${label} must enforce rate limiting`
    );
  }

  assert.match(
    botsById,
    /existing\.ownerWallet\s*!==/,
    "/api/bots/[id] must enforce ownerWallet authorization (IDOR/BOLA protection)"
  );
  assert.doesNotMatch(
    botsIndex,
    /searchParams\.get\(["']wallet["']\)/,
    "GET /api/bots must never return bots by unauthenticated ?wallet= query param (IDOR protection)"
  );
  assert.match(
    botsTick,
    /existing\.ownerWallet\s*!==/,
    "/api/bots/[id]/tick must enforce ownerWallet authorization"
  );
});

test("F-02: bot Pine script encryption fails closed in production without hardcoded fallback", () => {
  const cryptoSrc = readRepoFile("packages/core/src/bots/crypto.ts");
  assert.match(
    cryptoSrc,
    /NODE_ENV\s*===\s*["']production["']/,
    "deriveKey must check NODE_ENV === 'production' and refuse fallback keys"
  );
  assert.match(
    cryptoSrc,
    /throw new Error\(/,
    "deriveKey must throw when TEMPER_BOT_ENCRYPTION_KEY is missing in production"
  );
});

test("F-03: TradingView webhook fails closed in production and gates GET /api/webhook/tv", () => {
  const calibrationSrc = readRepoFile("packages/core/src/shadow/calibration.ts");
  const webhookRoute = readRepoFile("apps/web/src/app/api/webhook/tv/route.ts");

  assert.match(
    calibrationSrc,
    /NODE_ENV\s*===\s*["']production["']/,
    "validateTradingViewPayload must fail closed in production when TEMPER_WEBHOOK_SECRET is unset"
  );
  assert.match(
    webhookRoute,
    /requireWalletSession|isAuthorizedAdmin|authorization/i,
    "GET /api/webhook/tv must authenticate callers before exposing live webhook history"
  );
});

test("F-04: root package.json does not pin vulnerable uuid 8.3.2 override", () => {
  const pkg = JSON.parse(readRepoFile("package.json"));
  assert.notEqual(
    pkg.overrides?.uuid,
    "8.3.2",
    "Remove vulnerable uuid 8.3.2 override (GHSA-w5hq-g745-h8pq)"
  );
});

test("F-01b: wallet auth library enforces single-use nonces, constant-time HMAC, and strict cookie flags", () => {
  const authLib = readRepoFile("apps/web/src/lib/auth.ts");
  const verifyRoute = readRepoFile("apps/web/src/app/api/auth/verify/route.ts");

  assert.match(authLib, /store\.delete\(params\.nonce\)/, "Nonces must be single-use");
  assert.match(authLib, /timingSafeEqual/, "Session HMAC must use timingSafeEqual");
  assert.match(
    authLib,
    /NODE_ENV\s*===\s*["']production["']/,
    "Session secret must fail closed in production"
  );
  assert.match(verifyRoute, /httpOnly:\s*true/, "Session cookie must be HttpOnly");
  assert.match(verifyRoute, /sameSite:\s*["']strict["']/, "Session cookie must be SameSite=Strict");
});

test("F-05: owner setup delegates SPL Approve to policyPda and Anchor program enforces swap CPI + post-balance invariants", () => {
  const fwSrc = readRepoFile("packages/core/src/solana/firewall-program.ts");
  const approveBlock = fwSrc.slice(fwSrc.indexOf("buildSplApproveInstruction({"));
  assert.match(
    approveBlock.slice(0, 300),
    /delegate:\s*policyPda/,
    "buildOwnerSetupTransaction must grant SPL Approve to policyPda, not an EOA delegate"
  );
  assert.match(
    fwSrc,
    /export function buildExecuteGuardedSwapInstruction/,
    "firewall-program.ts must expose buildExecuteGuardedSwapInstruction for CPI execution"
  );

  const anchorSrc = readRepoFile("anchor/programs/temper-firewall/src/lib.rs");
  assert.match(
    anchorSrc,
    /pub fn execute_guarded_swap/,
    "temper-firewall Anchor program must implement execute_guarded_swap"
  );
  assert.match(
    anchorSrc,
    /PolicyNotTokenDelegate/,
    "execute_guarded_swap must require owner_input_ata delegate == Some(policy_key)"
  );
  assert.match(
    anchorSrc,
    /invoke_signed\(/,
    "execute_guarded_swap must execute Jupiter swap via invoke_signed with policy PDA seeds"
  );
  assert.match(
    anchorSrc,
    /PostBalanceInvariantFailed/,
    "execute_guarded_swap must enforce post-swap token balance invariants"
  );
});

test("F-06 & F-08: Caddyfile hardens CSP (no unsafe-eval) and forwards trusted X-Real-IP", () => {
  const caddyfile = readRepoFile("deploy/lightsail/Caddyfile");
  assert.doesNotMatch(
    caddyfile,
    /'unsafe-eval'/,
    "Caddyfile CSP must not allow 'unsafe-eval'"
  );
  assert.match(
    caddyfile,
    /header_up\s+X-Real-IP\s+\{remote_host\}/,
    "Caddyfile reverse_proxy must overwrite X-Real-IP with {remote_host}"
  );
});

test("F-07: Solana Actions mirror route enforces rate limiting and sanitizes errors", () => {
  const actionsSrc = readRepoFile(
    "apps/web/src/app/api/actions/mirror/[passportId]/route.ts"
  );
  assert.match(
    actionsSrc,
    /checkRateLimit/,
    "POST /api/actions/mirror/[passportId] must enforce rate limiting"
  );
  assert.doesNotMatch(
    actionsSrc,
    /"Access-Control-Allow-Methods":\s*"[^"]*PUT/,
    "CORS should not advertise unimplemented PUT method"
  );
  assert.doesNotMatch(
    actionsSrc,
    /const msg = err instanceof Error \? err\.message/,
    "POST /api/actions/mirror/[passportId] should not return raw upstream err.message"
  );
});

test("F-08: rate limiter prefers X-Real-IP and does not trust leftmost X-Forwarded-For", () => {
  const rlSrc = readRepoFile("apps/web/src/lib/rate-limit.ts");
  assert.doesNotMatch(
    rlSrc,
    /xff\.split\(["'],["']\)\[0\]/,
    "getClientIp must not trust leftmost X-Forwarded-For entry"
  );
});

test("F-09: JSON disk store uses unique temp filenames per write", () => {
  const storeSrc = readRepoFile("packages/core/src/bots/store.ts");
  assert.doesNotMatch(
    storeSrc,
    /`\$\{filePath\}\.tmp\.\$\{process\.pid\}`/,
    "writeAllRaw must include a unique nonce/UUID in temp filenames to prevent concurrent write races"
  );
});

test("F-10: outbound MarketDataClient requests disable HTTP redirects", () => {
  const mdSrc = readRepoFile("packages/core/src/market-data/client.ts");
  assert.match(
    mdSrc,
    /redirect:\s*["']error["']/,
    "MarketDataClient.requestJson must set redirect: 'error' to prevent redirect-based key leakage / SSRF"
  );
});

test("F-10b: CLMM depth Jupiter fetch disables HTTP redirects", () => {
  const depthSrc = readRepoFile("packages/core/src/clmm/depth.ts");
  assert.match(
    depthSrc,
    /redirect:\s*["']error["']/,
    "clmm/depth.ts must set redirect: 'error' on outbound Jupiter quote fetches"
  );
});

test("F-12: server-side Pine evaluation uses timeout-bounded worker_threads sandbox", () => {
  const sandboxSrc = readRepoFile("packages/core/src/pine/sandbox.ts");
  assert.match(
    sandboxSrc,
    /worker_threads/,
    "sandbox.ts must isolate Pine execution in node:worker_threads"
  );
  assert.match(
    sandboxSrc,
    /worker\.terminate\(\)/,
    "sandbox.ts must terminate runaway workers on timeout"
  );
  const gateRoute = readRepoFile("apps/web/src/app/api/gate/evaluate/route.ts");
  const passportsRoute = readRepoFile("apps/web/src/app/api/passports/route.ts");
  assert.match(gateRoute, /evaluatePreFlightGateAsync/, "/api/gate/evaluate must use sandboxed async gate");
  assert.match(passportsRoute, /evaluatePreFlightGateAsync/, "/api/passports must use sandboxed async gate");
});
