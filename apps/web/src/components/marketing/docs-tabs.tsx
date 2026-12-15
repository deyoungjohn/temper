"use client";

import { useEffect, useState } from "react";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "../motion/tabs";
import { MotionPagination } from "../motion/pagination";


const POLICY_INVARIANTS = [
  {
    name: "Max Basis Spread Tolerance",
    value: "±75 bps",
    enforcement: "Hard Block",
    detail:
      "Rejects execution if on-chain Raydium mid-price diverges more than 75 bps from Pyth Hermes / global reference.",
  },
  {
    name: "Minimum CLMM Liquidity Floor",
    value: "$250,000",
    enforcement: "Hard Block",
    detail:
      "Blocks routing against thin pools where active liquidity falls below $250K.",
  },
  {
    name: "Mint & Pool Allowlist",
    value: "10 xStocks + USDC & SOL",
    enforcement: "Hard Block",
    detail:
      "Only verified Raydium CLMM xStocks mints plus USDC and wSOL are permitted; illiquid Ondo tokenized wrappers (e.g. NVDAon) and unverified tokens are rejected.",
  },
  {
    name: "Daily Notional & Loss Kill-Switch",
    value: "$500 / trade · $250 / day",
    enforcement: "Hard Block",
    detail:
      "Caps per-order size and halts automated routing when cumulative daily drawdown exceeds configured limit.",
  },
  {
    name: "Cryptographic Gate Binding",
    value: "SHA-256 + Thresholds FP",
    enforcement: "Hard Block",
    detail:
      "Requires a fresh 24h GATE_PASS matching the exact current Pine Script source hash before unlocking quotes.",
  },
];

const HONESTY_ROWS = [
  {
    claim: "Zero Lookahead / Repainting Static Check",
    category: "Enforced by Code",
    mechanism: "AST linter blocks GATE_PASS on any ERROR diagnostic.",
  },
  {
    claim: "70% Dev / 30% Unseen Holdout Split",
    category: "Enforced by Code",
    mechanism: "Deterministic slice in @temper/core evaluator; holdout metrics only.",
  },
  {
    claim: "Source-to-Gate Cryptographic Binding",
    category: "Enforced by Code",
    mechanism: "SHA-256(source) + thresholdsFingerprint verified before Firewall unlock.",
  },
  {
    claim: "Non-Custodial Execution (Zero Custom Anchor)",
    category: "Enforced by Code",
    mechanism: "Direct Jupiter Swap V1 quotes + standard SPL Memo v2 program.",
  },
  {
    claim: "Historical Holdout Sharpe & Max Drawdown",
    category: "Measured (Not Guaranteed)",
    mechanism: "Computed on past Raydium OHLCV; future market regimes can diverge.",
  },
  {
    claim: "3-Way Shadow Reality Check & CLMM Slippage",
    category: "Measured (Point-in-Time)",
    mechanism: "Derived from live pool telemetry & Jupiter quotes at execution time.",
  },
];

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
    desc: "Executes the 70/30 Dual-Window Preflight Gate and mints a 24h SHA-256 GATE_PASS.",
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

const VALID_DOC_TABS = new Set([
  "architecture",
  "metrics",
  "linter",
  "gate",
  "firewall",
  "webhooks",
  "memo",
  "api",
]);

export function DocsTabs() {
  const [activeTab, setActiveTab] = useState("architecture");
  const [apiPage, setApiPage] = useState(1);
  const apiPageSize = 8;
  const visibleEndpoints = API_ENDPOINTS.slice((apiPage - 1) * apiPageSize, apiPage * apiPageSize);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const tabParam = params.get("tab");
    if (tabParam && VALID_DOC_TABS.has(tabParam)) {
      setActiveTab(tabParam);
    }
    const hash = window.location.hash.replace(/^#/, "");
    if (hash) {
      window.setTimeout(() => {
        const el = document.getElementById(hash);
        if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 120);
    }
  }, []);

  return (
    <Tabs value={activeTab} onValueChange={setActiveTab} sound variant="segment" className="space-y-6">
      <TabsList className="flex w-full flex-wrap justify-start gap-1 rounded-2xl p-1 lg:inline-flex lg:w-auto lg:flex-nowrap">
        <TabsTrigger value="architecture" className="px-3 py-1.5 text-xs">Architecture</TabsTrigger>
        <TabsTrigger value="metrics" className="px-3 py-1.5 text-xs">Backtest Metrics</TabsTrigger>
        <TabsTrigger value="linter" className="px-3 py-1.5 text-xs">Linter Rules</TabsTrigger>
        <TabsTrigger value="gate" className="px-3 py-1.5 text-xs">7-Point Gate</TabsTrigger>
        <TabsTrigger value="firewall" className="px-3 py-1.5 text-xs">Risk Firewall</TabsTrigger>
        <TabsTrigger value="webhooks" className="px-3 py-1.5 text-xs">Lightsail Worker</TabsTrigger>
        <TabsTrigger value="memo" className="px-3 py-1.5 text-xs">SPL Memo v2</TabsTrigger>
        <TabsTrigger value="api" className="px-3 py-1.5 text-xs">API Reference</TabsTrigger>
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
                <div className="text-xs font-semibold text-fg">
                  {card.title}
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-muted">{card.body}</p>
              </div>
            ))}
          </div>
        </div>

        <div id="clmm-depth" className="scroll-mt-24 rounded-xl border border-line bg-surface p-6 shadow-card">
          <h2 className="text-lg font-semibold text-fg">CLMM Depth &amp; Auto-TWAP Sizer</h2>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            Raydium CLMM and Orca Whirlpool pools concentrate liquidity inside active tick ranges.
            Larger swaps cross multiple tick boundaries and incur non-linear price impact. Temper
            queries live Jupiter Swap V1 quotes across size tiers and recommends the minimum
            Auto-TWAP slice count needed to stay within your slippage cap.
          </p>
        </div>
      </TabsContent>

      <TabsContent value="metrics" className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div id="net-profit" className="scroll-mt-24 rounded-xl border border-line bg-surface p-5 shadow-card">
            <h2 className="text-base font-semibold text-fg">Net Profit</h2>
            <p className="mt-2 text-xs leading-relaxed text-muted">
              Cumulative realized dollar PnL across all closed trades in the loaded Solana OHLCV
              window, computed locally by Temper&apos;s OpenPineScript engine using your script&apos;s
              initial capital, position sizing, commission, and slippage settings. Updates live bar-by-bar
              during Bar Replay. Net Profit can be negative even with a positive Win Rate when average
              losing trade size exceeds average winning trade size.
            </p>
          </div>

          <div id="closed-trades" className="scroll-mt-24 rounded-xl border border-line bg-surface p-5 shadow-card">
            <h2 className="text-base font-semibold text-fg">Closed Trades</h2>
            <p className="mt-2 text-xs leading-relaxed text-muted">
              Total completed round-trip entry-to-exit lifecycles executed inside the loaded candle
              series (excluding any still-open position on the final bar). The 7-Point Preflight Gate
              requires at least 1 closed trade in the unseen 30% holdout window so empty or inactive
              scripts cannot pass.
            </p>
          </div>

          <div id="win-rate" className="scroll-mt-24 rounded-xl border border-line bg-surface p-5 shadow-card">
            <h2 className="text-base font-semibold text-fg">Win Rate</h2>
            <p className="mt-2 text-xs leading-relaxed text-muted">
              Percentage of closed trades that finished with strictly positive net PnL after modeled
              fees: <code>(Winning Closed Trades / Total Closed Trades) × 100%</code>. Always pair
              Win Rate with Net Profit and Max Drawdown to evaluate payoff asymmetry.
            </p>
          </div>

          <div id="max-drawdown" className="scroll-mt-24 rounded-xl border border-line bg-surface p-5 shadow-card">
            <h2 className="text-base font-semibold text-fg">Max Drawdown</h2>
            <p className="mt-2 text-xs leading-relaxed text-muted">
              Largest peak-to-trough percentage decline in strategy equity across the replay window:
              <code>(Peak Equity − Trough Equity) / Peak Equity × 100%</code>. The Preflight Gate
              enforces a hard <code>&lt;= 15.0%</code> cap on the unseen 30% holdout slice, and live
              bots enforce your configured Max Drawdown Kill Switch.
            </p>
          </div>
        </div>
      </TabsContent>

      <TabsContent value="linter" className="space-y-4">
        <div className="overflow-hidden rounded-xl border border-line bg-surface shadow-card">
          <div className="border-b border-line px-6 py-4">
            <h2 className="text-lg font-semibold text-fg">Static Pine Forensics</h2>
            <p className="mt-1 text-xs text-muted">
              Four deterministic rules execute before any strategy enters the Preflight Gate.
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
                    <span className="text-xs font-semibold text-fg">
                      {rule.code}
                    </span>
                    <span className="text-sm font-medium text-fg">{rule.name}</span>
                  </div>
                  <p className="text-xs text-muted">{rule.detail}</p>
                </div>
                <span className="rounded-full border border-line bg-bg px-2.5 py-0.5 text-[10px] font-semibold text-muted">
                  {rule.severity}
                </span>
              </div>
            ))}
          </div>
        </div>
      </TabsContent>

      <TabsContent value="gate" className="space-y-4">
        <div id="preflight-gate" className="scroll-mt-24 rounded-xl border border-line bg-surface p-6 shadow-card">
          <h2 className="text-lg font-semibold text-fg">7-Point Preflight Gate</h2>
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
                className="rounded-lg border border-line bg-bg px-4 py-2.5 text-xs text-fg"
              >
                {item}
              </li>
            ))}
          </ul>
        </div>
      </TabsContent>

      <TabsContent value="firewall" className="space-y-4">
        <div id="risk-firewall" className="scroll-mt-24 rounded-xl border border-line bg-surface p-6 shadow-card">
          <h2 className="text-lg font-semibold text-fg">Active Pre-Trade Policy Invariants</h2>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            Every live order request must satisfy all five deterministic invariants before a
            Jupiter Swap V1 quote is unlocked. Any violation returns a structured{" "}
            <code>FIREWALL_BLOCK</code> with the exact failing invariant.
          </p>
          <div className="mt-5 divide-y divide-line">
            {POLICY_INVARIANTS.map((inv) => (
              <div
                key={inv.name}
                className="flex flex-wrap items-start justify-between gap-4 py-3.5 first:pt-0 last:pb-0"
              >
                <div className="max-w-2xl">
                  <div className="text-sm font-medium text-fg">{inv.name}</div>
                  <p className="mt-0.5 text-xs text-muted">{inv.detail}</p>
                </div>
                <div className="text-right">
                  <div className="text-xs font-semibold text-fg">
                    {inv.value}
                  </div>
                  <div className="mt-0.5 text-[10px] uppercase text-muted">
                    {inv.enforcement}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-line bg-surface p-6 shadow-card">
          <h2 className="text-lg font-semibold text-fg">
            Enforced-by-Code vs. Measured Honesty Table
          </h2>
          <p className="mt-1.5 text-xs text-muted">
            Clear separation between deterministic invariants enforced in code and empirical market measurements.
          </p>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-line text-xs uppercase text-muted">
                <tr>
                  <th className="py-3 pr-4 font-medium">Property</th>
                  <th className="px-4 py-3 font-medium">Classification</th>
                  <th className="py-3 pl-4 font-medium">Verification Mechanism</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {HONESTY_ROWS.map((row) => (
                  <tr key={row.claim} className="align-top">
                    <td className="py-3 pr-4 font-medium text-fg">{row.claim}</td>
                    <td className="px-4 py-3">
                      <span className="inline-flex whitespace-nowrap rounded-full border border-line bg-surface-2 px-2.5 py-0.5 text-[11px] font-medium text-fg">
                        {row.category}
                      </span>
                    </td>
                    <td className="py-3 pl-4 text-xs text-muted">{row.mechanism}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <div id="basis-spread" className="scroll-mt-24 rounded-xl border border-line bg-surface p-5 shadow-card">
            <h3 className="text-sm font-semibold text-fg">Onchain Basis Spread Cap</h3>
            <p className="mt-1.5 text-xs leading-relaxed text-muted">
              Measures divergence in basis points between the Solana DEX pool mid-price and the
              global equity reference price. Every live swap bundles a fresh Ed25519 CoinGecko
              attestation verified onchain by the Anchor firewall before Jupiter Swap V1 executes.
            </p>
          </div>
          <div id="curated-equities" className="scroll-mt-24 rounded-xl border border-line bg-surface p-5 shadow-card">
            <h3 className="text-sm font-semibold text-fg">Curated Equities Allowlist</h3>
            <p className="mt-1.5 text-xs leading-relaxed text-muted">
              All 41 curated tokenized equity pools across xStocks, Backpack Securities, and
              PreStocks map verified Solana mainnet pool addresses to audited Token-2022/SPL mints.
            </p>
          </div>
          <div id="cycle-simulation" className="scroll-mt-24 rounded-xl border border-line bg-surface p-5 shadow-card">
            <h3 className="text-sm font-semibold text-fg">1-Cycle Dry-Run Simulation</h3>
            <p className="mt-1.5 text-xs leading-relaxed text-muted">
              Previews a complete automated execution cycle using your live wallet balances and real
              Jupiter V1 dry quotes with zero wallet signature and zero funds spent.
            </p>
          </div>
          <div id="policy-pda" className="scroll-mt-24 rounded-xl border border-line bg-surface p-5 shadow-card">
            <h3 className="text-sm font-semibold text-fg">Onchain Policy PDA</h3>
            <p className="mt-1.5 text-xs leading-relaxed text-muted">
              Each deployed bot creates a deterministic Solana Program Derived Address (Policy PDA)
              bound to your owner wallet. Funds remain in your wallet ATAs with a bounded SPL
              allowance, and Anchor verifies your basis cap, 24h spend cap, equity allowlist, and
              strategy fingerprint onchain before every Jupiter V1 swap. Revoking closes the
              delegation immediately onchain.
            </p>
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
              <div className="text-xs font-semibold text-fg">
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
              <div className="text-xs font-semibold text-success">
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
          <pre className="mt-4 overflow-x-auto rounded-lg border border-line bg-bg p-4 text-xs text-fg">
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
            {visibleEndpoints.map((ep) => (
              <div
                key={ep.path}
                className="flex flex-wrap items-center justify-between gap-2 px-6 py-3.5"
              >
                <div className="flex items-center gap-2.5">
                  <span className="rounded border border-line bg-bg px-2 py-0.5 text-[10px] font-semibold text-fg">
                    {ep.method}
                  </span>
                  <code className="text-xs text-fg">{ep.path}</code>
                </div>
                <span className="text-xs text-muted">{ep.desc}</span>
              </div>
            ))}
          </div>
          {API_ENDPOINTS.length > apiPageSize && (
            <div className="px-6 pb-4">
              <MotionPagination
                page={apiPage}
                totalItems={API_ENDPOINTS.length}
                pageSize={apiPageSize}
                onPageChange={setApiPage}
              />
            </div>
          )}
        </div>
      </TabsContent>
    </Tabs>
  );
}
