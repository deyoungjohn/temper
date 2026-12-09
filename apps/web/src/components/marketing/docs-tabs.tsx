"use client";

import { Tabs, TabsList, TabsTrigger, TabsContent } from "../motion/tabs";

const LINTER_RULES = [
  {
    code: "PINE-001",
    severity: "ERROR",
    name: "Lookahead Bias",
    detail: "Detects barmerge.lookahead_on or future bar index offsets (close[-1]).",
  },
  {
    code: "PINE-002",
    severity: "ERROR",
    name: "Non-Standard Chart Repainting",
    detail: "Flags Heikin Ashi, Renko, Kagi, or Point & Figure synthetic bar feeds.",
  },
  {
    code: "PINE-003",
    severity: "WARN",
    name: "Missing US Session Guard",
    detail: "Warns when tokenized equity scripts lack regular US trading-hour filters.",
  },
  {
    code: "PINE-004",
    severity: "WARN",
    name: "Zero Slippage / Commission",
    detail: "Flags strategy() declarations omitting realistic CLMM fee & slippage inputs.",
  },
  {
    code: "PINE-005",
    severity: "ERROR",
    name: "Unbounded Position Sizing",
    detail: "Rejects scripts allocating >100% equity or missing pyramiding caps.",
  },
  {
    code: "PINE-006",
    severity: "WARN",
    name: "Volume Floor Omitted",
    detail: "Recommends a moving-average volume filter to skip dead overnight candles.",
  },
  {
    code: "PINE-007",
    severity: "INFO",
    name: "Pine v5/v6 Header Check",
    detail: "Verifies explicit //@version=5 or //@version=6 directive for deterministic AST parsing.",
  },
];

const GATE_CHECKS = [
  "1. Zero Critical Linter Errors (lookahead / repainting clean)",
  "2. Minimum Bar Horizon (>= 120 OHLCV bars loaded for split)",
  "3. Strict 70% Train / 30% Unseen Holdout Partition",
  "4. Holdout Trade Count Floor (>= 1 closed trade in unseen 30%)",
  "5. Holdout Net Return Floor (beats catastrophic collapse threshold)",
  "6. Holdout Max Drawdown Ceiling (bounded tail risk)",
  "7. Cryptographic SHA-256 Strategy + Threshold Fingerprint",
];

const API_ENDPOINTS = [
  {
    method: "GET",
    path: "/api/market-data/ohlcv?pool=<address>&tf=1h",
    desc: "Returns normalized Raydium CLMM OHLCV bars for a verified xStocks pool.",
  },
  {
    method: "GET",
    path: "/api/market-data/basis?pool=<address>",
    desc: "Returns live pool mid-price, sanity-checked global reference price, and basis spread in bps.",
  },
  {
    method: "GET",
    path: "/api/market-data/health",
    desc: "Reports telemetry mode (Live API vs. Fixture) and remaining monthly credit budget.",
  },
  {
    method: "POST",
    path: "/api/firewall/quote",
    desc: "Validates Risk Firewall policy (mint allowlist, basis cap, depth floor) and fetches Jupiter v6 quote.",
  },
  {
    method: "POST",
    path: "/api/firewall/memo",
    desc: "Constructs the deterministic SPL Memo v2 payload binding strategy SHA-256 and gate verdict.",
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
        <TabsTrigger value="memo">SPL Memo v2</TabsTrigger>
        <TabsTrigger value="api">API Reference</TabsTrigger>
      </TabsList>

      <TabsContent value="architecture" className="space-y-4">
        <div className="rounded-xl border border-line bg-surface p-6 shadow-card">
          <h2 className="text-lg font-semibold text-fg">System Architecture</h2>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            Temper is structured as a strict two-package monorepo: a pure TypeScript core
            engine (<code>@temper/core</code>) and a Next.js App Router web terminal (
            <code>apps/web</code>). All market-data credentials stay strictly server-side in
            Route Handlers; the client never sees upstream API keys.
          </p>
          <div className="mt-5 grid gap-3 sm:grid-cols-3">
            {[
              {
                title: "@temper/core",
                body: "Static Pine AST linter, OpenPineScript replay adapter, 7-Point Gate evaluator, CLMM depth estimator, Risk Firewall policy engine, and SPL Memo v2 codec.",
              },
              {
                title: "Web Worker Replay",
                body: "Off-thread bar-by-bar execution isolates CPU-heavy backtests from the UI thread and supports instant cancellation on edits.",
              },
              {
                title: "Non-Custodial Routing",
                body: "Zero custom Anchor programs. Quotes route through Jupiter v6 against verified Raydium CLMM pools with optional SPL Memo v2 logging.",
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
              Seven deterministic rules execute before any strategy enters the replay worker.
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
            Passing the gate requires clearing all seven quantitative and structural checks.
            The resulting verdict is cryptographically bound to the script SHA-256 digest and
            exact threshold fingerprint.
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
            before a Jupiter v6 quote is returned. Any violation returns a structured{" "}
            <code>FIREWALL_BLOCK</code> with the exact failing invariant.
          </p>
          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            {[
              { label: "Basis Spread Cap", value: "±75 bps vs. global reference" },
              { label: "CLMM Liquidity Floor", value: "$250,000 minimum active TVL" },
              { label: "Mint Allowlist", value: "10 verified xStocks + USDC only" },
              { label: "Daily Kill-Switch", value: "Configurable max notional & loss cap" },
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

      <TabsContent value="memo" className="space-y-4">
        <div className="rounded-xl border border-line bg-surface p-6 shadow-card">
          <h2 className="text-lg font-semibold text-fg">SPL Memo v2 Audit Schema</h2>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            Temper attaches a compact UTF-8 JSON payload via Solana&apos;s standard SPL Memo
            program so every fill can be independently traced back to its exact Pine Script
            digest and market basis snapshot.
          </p>
          <pre className="mt-4 overflow-x-auto rounded-lg border border-line bg-bg p-4 font-mono text-xs text-fg">
{`{
  "v": 2,
  "app": "temper",
  "pool": "4Kq...xNVDA",
  "strategySha256": "e3b0c44298fc1c14...",
  "thresholdsFp": "7f9a2c10",
  "gate": "GATE_PASS",
  "basisBps": 12.4,
  "ts": 1765280000
}`}
          </pre>
        </div>
      </TabsContent>

      <TabsContent value="api" className="space-y-4">
        <div className="overflow-hidden rounded-xl border border-line bg-surface shadow-card">
          <div className="border-b border-line px-6 py-4">
            <h2 className="text-lg font-semibold text-fg">Server Route Handlers</h2>
            <p className="mt-1 text-xs text-muted">
              All endpoints run server-side with automatic fixture fallback when no API key is configured.
            </p>
          </div>
          <div className="divide-y divide-line">
            {API_ENDPOINTS.map((ep) => (
              <div key={ep.path} className="space-y-1 px-6 py-4">
                <div className="flex items-center gap-2.5">
                  <span className="rounded border border-line bg-bg px-2 py-0.5 font-mono text-[10px] font-semibold text-fg">
                    {ep.method}
                  </span>
                  <code className="font-mono text-xs text-fg">{ep.path}</code>
                </div>
                <p className="text-xs text-muted">{ep.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </TabsContent>
    </Tabs>
  );
}
