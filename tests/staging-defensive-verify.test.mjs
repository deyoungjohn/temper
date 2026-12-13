import test from "node:test";
import assert from "node:assert/strict";

/**
 * Defensive HTTP verification suite for local dev or owner-operated CI/staging.
 *
 * Usage (run by the repository owner against their own instance):
 *   TARGET_BASE_URL=http://127.0.0.1:3000 node --test tests/staging-defensive-verify.test.mjs
 *
 * Skips automatically when TARGET_BASE_URL is not set so `npm test` remains offline-safe.
 */
const BASE_URL = process.env.TARGET_BASE_URL?.trim().replace(/\/+$/, "");

test("Security headers are present and CSP disallows unsafe-eval", { skip: !BASE_URL }, async () => {
  const res = await fetch(`${BASE_URL}/`, { redirect: "manual" });
  assert.equal(res.headers.get("x-content-type-options"), "nosniff");
  assert.equal(res.headers.get("x-frame-options"), "DENY");
  assert.ok(res.headers.get("referrer-policy"), "Referrer-Policy header must be set");
  assert.ok(
    res.headers.get("cross-origin-resource-policy"),
    "Cross-Origin-Resource-Policy header must be set"
  );

  const csp = res.headers.get("content-security-policy") ?? "";
  assert.ok(csp.length > 0, "Content-Security-Policy header must be present");
  assert.doesNotMatch(csp, /'unsafe-eval'/, "CSP must not permit 'unsafe-eval'");
  assert.match(csp, /frame-ancestors 'none'/, "CSP must include frame-ancestors 'none'");
});

test("Unauthenticated bot endpoints hide user bots and block mutations with 401", { skip: !BASE_URL }, async () => {
  const listRes = await fetch(`${BASE_URL}/api/bots`);
  assert.ok(listRes.status === 200 || listRes.status === 401);
  if (listRes.status === 200) {
    const listBody = await listRes.json();
    assert.equal(listBody.authenticated, false);
    assert.deepEqual(listBody.bots, [], "GET /api/bots must not expose any bots when unauthenticated");
  }

  const createRes = await fetch(`${BASE_URL}/api/bots`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ name: "unauth-check" }),
  });
  assert.equal(createRes.status, 401, "POST /api/bots must require authentication");

  const patchRes = await fetch(`${BASE_URL}/api/bots/nonexistent-id`, {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ status: "PAUSED" }),
  });
  assert.equal(patchRes.status, 401, "PATCH /api/bots/[id] must require authentication");

  const tickRes = await fetch(`${BASE_URL}/api/bots/nonexistent-id/tick`, {
    method: "POST",
  });
  assert.equal(tickRes.status, 401, "POST /api/bots/[id]/tick must require authentication");
});

test("Unauthenticated GET /api/webhook/tv redacts live webhook events", { skip: !BASE_URL }, async () => {
  const res = await fetch(`${BASE_URL}/api/webhook/tv`);
  assert.ok(res.status === 200 || res.status === 401);
  if (res.status === 200) {
    const body = await res.json();
    assert.equal(body.authenticated, false);
    assert.equal(body.liveEventCount, 0, "GET /api/webhook/tv must not expose live events when unauthenticated");
  }
});

test("Unauthenticated /api/health/market-data redacts credit quota details", { skip: !BASE_URL }, async () => {
  const res = await fetch(`${BASE_URL}/api/health/market-data`);
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.status, "ok");
  assert.equal("budget" in body, false, "Quota budget must not be exposed without admin bearer token");
});

test("Malformed Solana addresses and invalid JSON return 400 without stack traces", { skip: !BASE_URL }, async () => {
  const poolRes = await fetch(`${BASE_URL}/api/pools/not-a-valid-address/basis`);
  assert.equal(poolRes.status, 400);
  const poolText = await poolRes.text();
  assert.doesNotMatch(poolText, /at\s+\w+\s+\(|node_modules/i, "Response must not leak stack traces");

  const gateRes = await fetch(`${BASE_URL}/api/gate/evaluate`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: "{invalid-json",
  });
  assert.equal(gateRes.status, 400);
  const gateText = await gateRes.text();
  assert.doesNotMatch(gateText, /at\s+\w+\s+\(|node_modules/i, "Response must not leak stack traces");
});

test("Solana Actions CORS preflight omits unused PUT and Authorization", { skip: !BASE_URL }, async () => {
  const res = await fetch(`${BASE_URL}/api/actions/mirror/nvda-us-session-v1`, {
    method: "OPTIONS",
  });
  assert.equal(res.status, 204);
  const methods = res.headers.get("access-control-allow-methods") ?? "";
  const headers = res.headers.get("access-control-allow-headers") ?? "";
  assert.doesNotMatch(methods, /\bPUT\b/i);
  assert.doesNotMatch(headers, /\bAuthorization\b/i);
});
