import { FileCheck2, Lock, ShieldAlert, ShieldCheck } from "lucide-react";
import { ALLOWLISTED_XSTOCKS_MINTS, VERIFIED_XSTOCKS_POOLS } from "@temper/core";
import { PageHeader } from "@/components/shell/page-header";
import { KpiCard } from "@/components/shell/kpi-card";
import { SectionCard } from "@/components/shell/section-card";

const POLICY_INVARIANTS = [
  {
    name: "Max Basis Spread Tolerance",
    value: "±75 bps",
    enforcement: "Hard Block",
    detail:
      "Rejects execution if on-chain Raydium mid-price diverges more than 75 bps from sanity-checked global reference.",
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
    value: "Stateless Policy Check",
    enforcement: "Hard Block",
    detail:
      "Caps per-order size and halts automated routing when cumulative daily drawdown exceeds configured limit.",
  },
  {
    name: "Cryptographic Gate Binding",
    value: "SHA-256 + Thresholds FP",
    enforcement: "Hard Block",
    detail:
      "Requires a fresh GATE_PASS matching the exact current Pine Script source hash before unlocking quotes.",
  },
];

export default function FirewallPage() {
  const allowlistedCount = Object.keys(ALLOWLISTED_XSTOCKS_MINTS).length;
  const xStocksCount = VERIFIED_XSTOCKS_POOLS.length;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Risk Firewall"
        description="Deterministic pre-trade policy engine enforced before every Jupiter Swap V1 quote and SPL Memo v2 order."
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiCard
          icon={ShieldCheck}
          label="Basis Cap"
          value="±75 bps"
          sublabel="Pool vs. global ref"
        />
        <KpiCard
          icon={Lock}
          label="Liquidity Floor"
          value="$250K"
          sublabel="Active CLMM depth"
        />
        <KpiCard
          icon={ShieldAlert}
          label="Allowlisted Mints"
          value={allowlistedCount}
          sublabel={`${xStocksCount} xStocks + USDC & SOL`}
        />
        <KpiCard
          icon={FileCheck2}
          label="Audit Protocol"
          value="Memo v2"
          sublabel="Zero custom Anchor"
        />
      </div>

      <SectionCard
        icon={Lock}
        title="Active Pre-Trade Policy Invariants"
        description="Every live order request must satisfy all five invariants simultaneously."
      >
        <div className="divide-y divide-line">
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
                <div className="font-mono text-xs font-semibold text-fg">
                  {inv.value}
                </div>
                <div className="mt-0.5 font-mono text-[10px] uppercase text-muted">
                  {inv.enforcement}
                </div>
              </div>
            </div>
          ))}
        </div>
      </SectionCard>

      <SectionCard
        icon={FileCheck2}
        title="SPL Memo v2 On-Chain Payload Schema"
        description="Compact UTF-8 JSON embedded into each Solana swap transaction for immutable strategy attribution."
      >
        <pre className="overflow-x-auto rounded-control border border-line bg-surface-2 p-4 font-mono text-xs text-fg">
{`{
  "v": 2,
  "app": "temper",
  "pool": "<verified_raydium_clmm_pool>",
  "strategySha256": "<64_char_hex_digest>",
  "thresholdsFp": "<gate_thresholds_fingerprint>",
  "gate": "GATE_PASS",
  "basisBps": 12.4,
  "ts": 1765280000
}`}
        </pre>
      </SectionCard>
    </div>
  );
}
