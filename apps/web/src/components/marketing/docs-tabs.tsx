"use client";

import { Tabs, TabsList, TabsTrigger, TabsContent } from "../motion/tabs";

const LINTER_RULES = [
  {
    code: "LOOKAHEAD_BIAS",
    severity: "ERROR",
    name: "Lookahead Bias (Blocks Live Gate)",
    detail: "Detects barmerge.lookahead_on in request.security() calls.",
  },
  {
    code: "REPAINTING_SECURITY",
    severity: "WARN",
    name: "Repainting Multi-Timeframe Security",
    detail: "Flags request.security() without [1] offset or barstate.isconfirmed guard.",
  },
  {
    code: "INTRABAR_MISMATCH",
    severity: "WARN",
    name: "Intrabar Execution Mismatch",
    detail: "Flags calc_on_every_tick=true which diverges from closed-bar worker replay.",
  },
  {
    code: "UNBOUNDED_RISK",
    severity: "WARN",
    name: "Unbounded Position Risk",
    detail: "Flags strategy.entry() lacking a matching strategy.exit(..., stop=...) or strategy.close().",
  },
];

const GATE_CHECKS = [
  "1. Static Lint Errors == 0 (zero lookahead bias)",
  "2. Unseen Holdout Closed Trades >= 1 (strict 70% Dev / 30% Holdout split)",
  "3. Unseen Holdout Max Drawdown <= 15.0%",
  "4. Avg CLMM Slippage Drag <= 75 bps (regime-scaled by UTC volume)",
  "5. Active Pool Liquidity Floor >= $250,000",
  "6. Weekend (Sat–Sun UTC) Loss Share <= 40%",
  "7. Cross-Venue Basis Spread Breach Rate <= 10%",
];

const API_ENDPOINTS = [
  {
    method: "GET",
    path: "/api/pools",
    desc: "Lists the 10 verified Raydium CLMM xStocks pools and supports ?query= live Solana pool search (excluding illiquid Ondo wrappers).",
  },
  {
    method: "GET",
    path: "/api/pools/[address]/ohlcv?timeframe=1h",
    desc: "Returns normalized Solana OHLCV bars (15m/1h/1d) with 60s server cache and fixture fallback.",
  },
  {
    method: "GET",
    path: "/api/pools/[address]/basis",
    desc: "Returns live pool mid-price, sanity-checked global spot reference, and basis spread in bps.",
  },
  {
    method: "GET",
    path: "/api/pools/[address]/depth",
    desc: "Runs the 5-tier CLMM Depth Ladder ($100 to $50K) and Auto-TWAP slicing planner.",
  },
  {
    method: "POST",
    path: "/api/gate/evaluate",
    desc: "Executes the 70/30 Dual-Window Pre-Flight Gate and mints a 24h SHA-256 GATE_PASS.",
  },
  {
    method: "POST",
    path: "/api/firewall/check",
    desc: "Evaluates all Pre-Trade Risk Firewall invariants and builds compact SPL Memo v2 payloads.",
  },
  {
    method: "GET / POST",
    path: "/api/webhook/tv",
    desc: "Receives TradingView Alerts (or free simulated alerts) and serves the shared live webhook feed.",
  },
  {
    method: "GET / POST",
    path: "/api/passports",
    desc: "Lists or mints public Strategy Passports viewable at /passport/[id].",
  },
  {
    method: "GET / POST",
    path: "/api/actions/mirror/[passportId]",
    desc: "Spec-compliant Solana Actions / Blinks v2.1.3 endpoint for non-custodial 1-tap mirroring.",
  },
  {
    method: "GET",
    path: "/api/health",
    desc: "Reports service health, webhook mode (LIVE_TRADINGVIEW vs LOCAL_NO_SUB), and telemetry status.",
  },
];

export function DocsTabs() {
  return (
    <Tabs defaultValue="architecture" sound variant="segment" className="space-y-6">
      <TabsList className="w-full justify-start overflow-x-auto">
        <TabsTrigger value="architecture">Architecture</TabsTrigger>
        <TabsTrigger value="linter">Linter Rules</TabsTrigger>
        <TabsTrigger value="gate">7-Point Gate</TabsTrigger>
        <TabsTrigger value="firewall">Risk Firewall</TabsTrigger>
        <TabsTrigger value="webhooks">Webhooks &amp; Lightsail</TabsTrigger>
        <TabsTrigger value="memo">SPL Memo v2</TabsTrigger>
        <TabsTrigger value="api">API Reference</TabsTrigger>
      </TabsList>

      <TabsContent value="architecture" className="space-y-4">
        <div className="rounded-xl border border-line bg-surface p-6 shadow-card">
          <h2 className="text-lg font-semibold text-fg">System Architecture</h2>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            Temper is structured as a three-package TypeScript monorepo: a pure core engine (
            <code>@temper/core</code>), a Next.js 15 App Router web terminal (<code>apps/web</code>
            ), and a 24/7 headless execution worker (<code>apps/worker</code>). All telemetry
            credentials stay strictly server-side; the browser never sees upstream API keys.
          </p>
          <div className="mt-5 grid gap-3 sm:grid-cols-3">
            {[
              {
                title: "@temper/core",
                body: "Static Pine risk linter, OpenPineScript replay adapter, 7-Point Gate evaluator, CLMM depth ladder, Risk Firewall, Shadow Calibration, and SPL Memo v2 codec.",
              },
              {
                title: "apps/web (Next.js 15)",
                body: "Off-thread Browser Web Worker replay, Lightweight Charts v5 terminal, public Strategy Passports, Solana Blinks, and shared TradingView webhook feed.",
              },
              {
                title: "apps/worker (24/7 Engine)",
                body: "Long-lived Node.js worker running side-by-side on AWS Lightsail via pm2, streaming closed bars through the identical OpenPineScript + Risk Firewall stack.",
              },
            ].map((card) => (
              <div
                key={card.title}
                className="rounded-lg border border-line bg-bg p-4"
              >
                <div className="font-mono text-xs font-semibold text-fg">
                  {card.title}
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-muted">{card.body}</p>
              </div>
            ))}
          </div>
        </div>
      </TabsContent>

      <TabsContent value="linter" className="space-y-4">
        <div className="overflow-hidden rounded-xl border border-line bg-surface shadow-card">
          <div className="border-b border-line px-6 py-4">
            <h2 className="text-lg font-semibold text-fg">Static Pine Forensics</h2>
            <p className="mt-1 text-xs text-muted">
              Four deterministic rules execute before any strategy enters the Pre-Flight Gate.
            </p>
          </div>
          <div className="divide-y divide-line">
            {LINTER_RULES.map((rule) => (
              <div
                key={rule.code}
                className="flex flex-wrap items-start justify-between gap-3 px-6 py-4"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-fg">
                      {rule.code}
                    </span>
                    <span className="text-sm font-medium text-fg">{rule.name}</span>
                  </div>
                  <p className="text-xs text-muted">{rule.detail}</p>
                </div>
                <span className="rounded-full border border-line bg-bg px-2.5 py-0.5 font-mono text-[10px] font-semibold text-muted">
                  {rule.severity}
                </span>
              </div>
            ))}
          </div>
        </div>
      </TabsContent>

      <TabsContent value="gate" className="space-y-4">
        <div className="rounded-xl border border-line bg-surface p-6 shadow-card">
          <h2 className="text-lg font-semibold text-fg">7-Point Pre-Flight Gate</h2>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            Passing the gate requires clearing all seven quantitative and structural checks on
            the unseen 30% holdout window. The resulting 24h <code>GATE_PASS</code> is
            cryptographically bound to the script SHA-256 digest and immutable threshold
            fingerprint.
          </p>
          <ul className="mt-5 space-y-2.5">
            {GATE_CHECKS.map((item) => (
              <li
                key={item}
                className="rounded-lg border border-line bg-bg px-4 py-2.5 font-mono text-xs text-fg"
              >
                {item}
              </li>
            ))}
          </ul>
        </div>
      </TabsContent>

      <TabsContent value="firewall" className="space-y-4">
        <div className="rounded-xl border border-line bg-surface p-6 shadow-card">
          <h2 className="text-lg font-semibold text-fg">Pre-Trade Risk Firewall</h2>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            Every live order request passes through a stateless deterministic policy check
            before a Jupiter quote is built. Any violation returns a structured{" "}
            <code>FIREWALL_BLOCK</code> with the exact failing invariant and logs to the
            Blocked-Trade Audit Log.
          </p>
          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            {[
              { label: "Basis Spread Cap", value: "±75 bps vs. global reference" },
              { label: "CLMM Liquidity Floor", value: "$250,000 minimum active TVL" },
              { label: "Mint Allowlist", value: "Verified xStocks + USDC/wSOL only" },
              { label: "Daily Kill-Switch", value: "Per-trade notional & daily loss cap" },
            ].map((row) => (
              <div
                key={row.label}
                className="rounded-lg border border-line bg-bg p-4"
              >
                <div className="text-xs text-muted">{row.label}</div>
                <div className="mt-1 font-mono text-sm font-semibold text-fg">
                  {row.value}
                </div>
              </div>
            ))}
          </div>
        </div>
      </TabsContent>

      <TabsContent value="webhooks" className="space-y-4">
        <div className="rounded-xl border border-line bg-surface p-6 shadow-card">
          <h2 className="text-lg font-semibold text-fg">
            Dual-Mode TradingView Webhooks &amp; AWS Lightsail
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            Temper runs cleanly in two modes from the exact same codebase — zero TradingView
            subscription is required to clone, run, or test locally, while the live AWS Lightsail
            deployment streams real TradingView Premium webhooks to every visitor.
          </p>
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <div className="rounded-lg border border-line bg-bg p-4">
              <div className="font-mono text-xs font-semibold text-fg">
                1. Local No-Sub Mode (Default)
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-muted">
                When <code>TEMPER_WEBHOOK_SECRET</code> is unset, anyone can run Temper locally
                with deterministic fixtures and trigger both clean executions and +140 bps basis
                breaches via the built-in <strong>Simulate Live Alert</strong> buttons in the{" "}
                <strong>Shadow &amp; Webhook</strong> tab.
              </p>
            </div>
            <div className="rounded-lg border border-success/35 bg-success-bg/30 p-4">
              <div className="font-mono text-xs font-semibold text-success">
                2. Full Live TradingView Feed (Lightsail)
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-muted">
                On the hosted AWS Lightsail server (<code>pm2</code> running{" "}
                <code>temper-web</code> + <code>temper-worker</code> behind Caddy HTTPS), real
                TradingView Premium Alerts push bar-close webhooks into{" "}
                <code>POST /api/webhook/tv</code>. Every visitor sees live alerts in real time
                via <code>GET /api/webhook/tv</code> without needing their own subscription.
              </p>
            </div>
          </div>
        </div>
      </TabsContent>

      <TabsContent value="memo" className="space-y-4">
        <div className="rounded-xl border border-line bg-surface p-6 shadow-card">
          <h2 className="text-lg font-semibold text-fg">SPL Memo v2 Audit Schema</h2>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            Temper attaches a compact UTF-8 JSON payload (&le; 566 bytes) via Solana&apos;s
            standard SPL Memo v2 program (
            <code>MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr</code>) so every fill can be
            independently traced on Solscan to its exact Pine Script digest and basis snapshot.
          </p>
          <pre className="mt-4 overflow-x-auto rounded-lg border border-line bg-bg p-4 font-mono text-xs text-fg">
{`{
  "app": "temper",
  "v": 1,
  "pool": "4Kq...xNVDA",
  "sha": "e3b0c44298fc",
  "gp": "gp_nvda_us_session_v1",
  "tfp": "bfd43a05409b",
  "sig": 133.5,
  "sim": 133.55,
  "jup": 133.61,
  "drag": 8.5,
  "basis": 14.0,
  "mode": "auto"
}`}
          </pre>
        </div>
      </TabsContent>

      <TabsContent value="api" className="space-y-4">
        <div className="overflow-hidden rounded-xl border border-line bg-surface shadow-card">
          <div className="border-b border-line px-6 py-4">
            <h2 className="text-lg font-semibold text-fg">Server Route Handlers</h2>
            <p className="mt-1 text-xs text-muted">
              All endpoints run server-side with automatic fixture fallback when no telemetry key
              is configured.
            </p>
          </div>
          <div className="divide-y divide-line">
            {API_ENDPOINTS.map((ep) => (
              <div
                key={ep.path}
                className="flex flex-wrap items-center justify-between gap-2 px-6 py-3.5"
              >
                <div className="flex items-center gap-2.5">
                  <span className="rounded border border-line bg-bg px-2 py-0.5 font-mono text-[10px] font-semibold text-fg">
                    {ep.method}
                  </span>
                  <code className="font-mono text-xs text-fg">{ep.path}</code>
                </div>
                <span className="text-xs text-muted">{ep.desc}</span>
              </div>
            ))}
          </div>
        </div>
      </TabsContent>
    </Tabs>
  );
}
