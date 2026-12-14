import type { Metadata } from "next";
import Link from "next/link";
import { Activity, Code2 } from "lucide-react";
import {
  CURATED_EQUITY_POOLS,
  MarketDataClient,
  PINE_PRESETS,
  listPassports,
  listPublicBots,
} from "@temper/core";
import { PageHeader } from "@/components/shell/page-header";
import {
  OverviewTransactionsTable,
  type OverviewTransactionRow,
} from "@/components/OverviewTransactionsTable";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Overview",
  description:
    "Launch Temper's Automated Trading Terminal or Pine Script Backtester and monitor every executed Solana transaction.",
};

export default async function AppOverviewPage() {
  const md = new MarketDataClient();
  const bots = listPublicBots();
  const passports = listPassports();
  const activeBotsCount = bots.filter((b) => b.status === "ACTIVE").length;
  const userPassportsCount = passports.filter((p) => !p.seeded).length;
  const curatedEquitiesCount = CURATED_EQUITY_POOLS.length;
  const presetsCount = PINE_PRESETS.length;

  const initialRows: OverviewTransactionRow[] = [];

  for (const bot of bots) {
    if (bot.setupSignature) {
      initialRows.push({
        id: `policy-setup-${bot.id}`,
        timestamp: bot.createdAt,
        category: "policy",
        typeLabel: "Policy Setup",
        strategyName: bot.name,
        ticker: bot.ticker,
        ownerWallet: bot.ownerWallet,
        fundingLabel: `${bot.fundingAsset} cap`,
        notionalUsd: bot.dailySpendCapUsd,
        statusLabel: "Initialized",
        statusTone: "accent",
        signature: bot.setupSignature,
        explorerUrl: `https://solscan.io/tx/${bot.setupSignature}`,
        detailHref: bot.policyPda ? `/app/terminal/${encodeURIComponent(bot.policyPda)}` : "/app/terminal",
        note: "Onchain Risk Firewall Policy PDA initialized.",
      });
    }

    if (bot.revokeSignature) {
      initialRows.push({
        id: `policy-revoke-${bot.id}`,
        timestamp: bot.updatedAt,
        category: "policy",
        typeLabel: "Policy Revoked",
        strategyName: bot.name,
        ticker: bot.ticker,
        ownerWallet: bot.ownerWallet,
        fundingLabel: bot.fundingAsset,
        notionalUsd: null,
        statusLabel: "Revoked",
        statusTone: "warning",
        signature: bot.revokeSignature,
        explorerUrl: `https://solscan.io/tx/${bot.revokeSignature}`,
        detailHref: bot.policyPda ? `/app/terminal/${encodeURIComponent(bot.policyPda)}` : "/app/terminal",
        note: "Owner revoked automated delegate authority onchain.",
      });
    }

    const seenBotBlocks = new Set<string>();
    for (const exec of bot.executions) {
      const isBlocked = exec.status === "BLOCKED";
      if (isBlocked) {
        const blkKey = `${exec.executedAt.slice(0, 10)}::${exec.reason}`;
        if (seenBotBlocks.has(blkKey)) continue;
        seenBotBlocks.add(blkKey);
      }
      const isExecuted = exec.status === "EXECUTED";
      const isSimulated = exec.status === "SIMULATED";
      initialRows.push({
        id: `exec-${bot.id}-${exec.id}`,
        timestamp: exec.executedAt,
        category: isBlocked ? "blocked" : "swap",
        typeLabel: isBlocked
          ? "Firewall Blocked"
          : exec.mode === "LIVE"
          ? "Live Swap"
          : "Paper Fill",
        strategyName: bot.name,
        ticker: exec.ticker,
        ownerWallet: bot.ownerWallet,
        fundingLabel: exec.signal === "SELL" ? `${exec.ticker} to ${exec.fundingAsset}` : `${exec.fundingAsset} to ${exec.ticker}`,
        notionalUsd: exec.orderUsd,
        statusLabel: isExecuted
          ? "Confirmed"
          : isSimulated
          ? "Simulated"
          : isBlocked
          ? "Blocked"
          : "Skipped",
        statusTone: isExecuted
          ? "success"
          : isSimulated
          ? "accent"
          : isBlocked
          ? "danger"
          : "muted",
        signature: exec.signature,
        explorerUrl:
          exec.explorerUrl ??
          (exec.signature ? `https://solscan.io/tx/${exec.signature}` : null),
        detailHref: bot.policyPda ? `/app/terminal/${encodeURIComponent(bot.policyPda)}` : "/app/terminal",
        note: exec.reason,
      });
    }
  }

  for (const passport of passports) {
    if (!passport.solscanMemoTxSignature) continue;
    initialRows.push({
      id: `passport-${passport.id}`,
      timestamp: passport.createdAtIso,
      category: "passport",
      typeLabel: "Passport Anchor",
      strategyName: passport.name,
      ticker: passport.ticker,
      ownerWallet: null,
      fundingLabel: "SPL Memo v2",
      notionalUsd: null,
      statusLabel: "Anchored",
      statusTone: "success",
      signature: passport.solscanMemoTxSignature,
      explorerUrl: `https://solscan.io/tx/${passport.solscanMemoTxSignature}`,
      detailHref: `/passport/${encodeURIComponent(passport.id)}`,
      note: "Strategy Passport SHA-256 anchored on Solana.",
    });
  }

  initialRows.sort(
    (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
  );

  return (
    <div className="min-w-0 space-y-5">
      <PageHeader
        title="Overview"
        description="Backtest Pine Script strategies against Solana tokenized equities, enforce onchain risk policies, and execute automated Jupiter swaps."
        action={
          <span className="inline-flex items-center gap-2 rounded-full border border-line bg-surface-2 px-3 py-1 text-xs font-medium text-fg">
            <span className="size-1.5 rounded-full bg-success" />
            {md.hasLiveApiKey ? "Live Solana Telemetry" : "Fixture Telemetry"}
          </span>
        }
      />

      {/* Two 50/50 Fixed Equal-Height Primary Workspace Cards */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Card 1: Terminal */}
        <section className="flex h-[288px] flex-col justify-between rounded-card border border-line bg-surface p-6 transition-colors hover:border-line-strong">
          <div className="space-y-3">
            <div>
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Activity className="size-4 text-muted" aria-hidden="true" />
                  <h2 className="text-xl font-medium tracking-[-0.02em] text-fg">
                    Terminal
                  </h2>
                </div>
                <span className="text-xs font-medium text-muted tabular-nums">
                  {activeBotsCount} Active
                </span>
              </div>
              <p className="mt-1.5 line-clamp-2 text-sm leading-relaxed text-muted">
                Deploy automated Pine Script bots funded in SOL or USDC, stress-test the onchain Risk Firewall, and inspect live CLMM equity depth.
              </p>
            </div>
          </div>

          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-2 rounded-control border border-line bg-surface-2/50 p-3">
              <div>
                <div className="text-[11px] font-caption text-muted">Active Bots</div>
                <div className="mt-0.5 text-sm font-semibold text-fg tabular-nums">
                  {activeBotsCount}
                </div>
              </div>
              <div>
                <div className="text-[11px] font-caption text-muted">Equities</div>
                <div className="mt-0.5 text-sm font-semibold text-fg tabular-nums">
                  {curatedEquitiesCount}
                </div>
              </div>
              <div>
                <div className="text-[11px] font-caption text-muted">Basis Cap</div>
                <div className="mt-0.5 text-sm font-semibold text-fg tabular-nums">
                  ±75 bps
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <Link
                href="/app/terminal"
                className="inline-flex h-9 items-center justify-center rounded-control bg-accent px-4 text-xs font-semibold text-accent-ink transition-colors hover:bg-accent-hover"
              >
                Open Terminal
              </Link>
              <Link
                href="/app/terminal?tab=firewall"
                className="inline-flex h-9 items-center justify-center rounded-control border border-line bg-surface-2 px-3.5 text-xs font-medium text-fg transition-colors hover:bg-surface"
              >
                Risk Firewall
              </Link>
              <Link
                href="/app/terminal?tab=markets"
                className="inline-flex h-9 items-center justify-center rounded-control border border-line bg-surface-2 px-3.5 text-xs font-medium text-fg transition-colors hover:bg-surface"
              >
                Markets
              </Link>
            </div>
          </div>
        </section>

        {/* Card 2: Backtester */}
        <section className="flex h-[288px] flex-col justify-between rounded-card border border-line bg-surface p-6 transition-colors hover:border-line-strong">
          <div className="space-y-3">
            <div>
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Code2 className="size-4 text-muted" aria-hidden="true" />
                  <h2 className="text-xl font-medium tracking-[-0.02em] text-fg">
                    Backtester
                  </h2>
                </div>
                <span className="text-xs font-medium text-muted tabular-nums">
                  {userPassportsCount} Passports
                </span>
              </div>
              <p className="mt-1.5 line-clamp-2 text-sm leading-relaxed text-muted">
                Write or upload .pine scripts, replay 70/30 out-of-sample Solana candles in a Web Worker, pass the 7-Point Preflight Gate, and mint Passports.
              </p>
            </div>
          </div>

          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-2 rounded-control border border-line bg-surface-2/50 p-3">
              <div>
                <div className="text-[11px] font-caption text-muted">Presets</div>
                <div className="mt-0.5 text-sm font-semibold text-fg tabular-nums">
                  {presetsCount}
                </div>
              </div>
              <div>
                <div className="text-[11px] font-caption text-muted">Passports</div>
                <div className="mt-0.5 text-sm font-semibold text-fg tabular-nums">
                  {userPassportsCount}
                </div>
              </div>
              <div>
                <div className="text-[11px] font-caption text-muted">Holdout Split</div>
                <div className="mt-0.5 text-sm font-semibold text-fg tabular-nums">
                  70 / 30
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <Link
                href="/app/backtester"
                className="inline-flex h-9 items-center justify-center rounded-control border border-line-strong bg-surface-2 px-4 text-xs font-medium text-fg transition-colors hover:bg-surface"
              >
                Open Backtester
              </Link>
              <Link
                href="/app/backtester?tab=strategies"
                className="inline-flex h-9 items-center justify-center rounded-control border border-line bg-surface-2 px-3.5 text-xs font-medium text-fg transition-colors hover:bg-surface"
              >
                Strategies
              </Link>
              <Link
                href="/app/backtester?tab=passports"
                className="inline-flex h-9 items-center justify-center rounded-control border border-line bg-surface-2 px-3.5 text-xs font-medium text-fg transition-colors hover:bg-surface"
              >
                Passports
              </Link>
            </div>
          </div>
        </section>
      </div>

      {/* Full-Width Transactions Table Below Both Cards */}
      <OverviewTransactionsTable initialRows={initialRows} />
    </div>
  );
}
