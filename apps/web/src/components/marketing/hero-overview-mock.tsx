import {
  Activity,
  CheckCircle2,
  Code2,
  LayoutGrid,
  Search,
  ShieldAlert,
} from "lucide-react";
import { TemperLogoMark } from "@/components/brand/logo";

const MOCK_ROWS = [
  {
    type: "Firewall Blocked",
    blocked: true,
    strategy: "GOOGLx Sell (Every 2m)",
    route: "GOOGLx to USDC · Daily spend cap ($6.00) reached.",
    notional: "$1.00",
    status: "Blocked",
    statusTone: "danger" as const,
    tx: "Offchain",
  },
  {
    type: "Live Swap",
    blocked: false,
    strategy: "GOOGLx Sell (Every 2m)",
    route: "Atomic GOOGLx → USDC sell verified onchain",
    notional: "$0.97",
    status: "Confirmed",
    statusTone: "success" as const,
    tx: "3mUr…nnvg",
  },
  {
    type: "Live Swap",
    blocked: false,
    strategy: "METAx Buy (Every 2m)",
    route: "Atomic USDC → METAx buy verified onchain",
    notional: "$1.00",
    status: "Confirmed",
    statusTone: "success" as const,
    tx: "2n2n…1FBu",
  },
  {
    type: "Policy Setup",
    blocked: false,
    strategy: "GOOGLx Sell (Every 2m)",
    route: "Onchain Risk Firewall Policy PDA initialized",
    notional: "$6.00",
    status: "Initialized",
    statusTone: "info" as const,
    tx: "5vB2…4pMj",
  },
];

export function HeroOverviewMock() {
  return (
    <div
      aria-label="Temper Overview workspace preview"
      className="mx-auto mt-12 max-w-5xl overflow-hidden rounded-[16px] border border-line bg-bg text-left shadow-[0_24px_60px_rgba(0,0,0,0.14)] dark:shadow-[0_28px_70px_rgba(0,0,0,0.55)]"
    >
      <div className="flex min-h-[380px]">
        {/* Left App Sidebar (Theme-Aware) */}
        <div className="hidden w-44 shrink-0 flex-col justify-between border-r border-line bg-surface p-3 md:flex">
          <div className="space-y-3">
            <div className="flex items-center gap-2 px-1">
              <TemperLogoMark />
              <span className="text-[13px] font-semibold tracking-[-0.02em] text-fg">
                Temper
              </span>
            </div>

            <div className="flex items-center gap-1.5 rounded-[8px] border border-line bg-bg-soft px-2.5 py-1.5 text-[11px] text-muted">
              <Search className="size-3 shrink-0" />
              <span>Search</span>
            </div>

            <div className="space-y-1 text-[11.5px]">
              <div className="flex items-center gap-2 rounded-[8px] bg-accent/15 px-2.5 py-1.5 font-semibold text-accent-text">
                <LayoutGrid className="size-3.5 shrink-0" />
                <span>Overview</span>
              </div>
              <div className="flex items-center gap-2 rounded-[8px] px-2.5 py-1.5 text-muted">
                <Activity className="size-3.5 shrink-0" />
                <span>Terminal</span>
              </div>
              <div className="flex items-center gap-2 rounded-[8px] px-2.5 py-1.5 text-muted">
                <Code2 className="size-3.5 shrink-0" />
                <span>Backtester</span>
              </div>
            </div>
          </div>

          <div className="rounded-[10px] border border-line bg-bg-soft px-2.5 py-2">
            <p className="text-[10.5px] font-semibold text-fg tabular-nums">BKWz…k36d</p>
            <p className="text-[9.5px] text-muted">Jupiter · Mainnet</p>
          </div>
        </div>

        {/* Main Overview Canvas */}
        <div className="min-w-0 flex-1 space-y-3.5 bg-bg p-4 sm:p-5">
          {/* Header Row */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-[12px] border border-line bg-surface px-4 py-3">
            <div>
              <p className="text-base font-semibold tracking-[-0.02em] text-fg">Overview</p>
              <p className="text-[11px] text-muted">
                Backtest Pine Script strategies against Solana tokenized equities, enforce onchain
                risk policies, and execute automated Jupiter swaps.
              </p>
            </div>
            <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-line bg-bg-soft px-2.5 py-1 text-[10.5px] font-medium text-fg">
              <span className="size-1.5 rounded-full bg-success" />
              Live Solana Telemetry
            </span>
          </div>

          {/* 2 Workspace Cards */}
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-[12px] border border-line bg-surface p-3.5">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-xs font-semibold text-fg">
                  <Activity className="size-3.5 text-muted" />
                  Terminal
                </span>
                <span className="text-[10.5px] font-medium text-muted">6 Active</span>
              </div>
              <div className="mt-3 grid grid-cols-3 gap-2 rounded-[8px] border border-line bg-bg-soft/70 px-3 py-2 text-[10.5px]">
                <div>
                  <p className="text-muted">Active Bots</p>
                  <p className="mt-0.5 text-xs font-semibold text-fg tabular-nums">6</p>
                </div>
                <div>
                  <p className="text-muted">Equities</p>
                  <p className="mt-0.5 text-xs font-semibold text-fg tabular-nums">41</p>
                </div>
                <div>
                  <p className="text-muted">Basis Cap</p>
                  <p className="mt-0.5 text-xs font-semibold text-fg tabular-nums">±75 bps</p>
                </div>
              </div>
              <div className="mt-3 flex flex-wrap gap-1.5 text-[10.5px]">
                <span className="rounded-[7px] bg-accent px-2.5 py-1 font-medium text-accent-ink">
                  Open Terminal
                </span>
                <span className="rounded-[7px] border border-line bg-bg-soft px-2.5 py-1 font-medium text-fg">
                  Risk Firewall
                </span>
                <span className="rounded-[7px] border border-line bg-bg-soft px-2.5 py-1 font-medium text-fg">
                  Markets
                </span>
              </div>
            </div>

            <div className="rounded-[12px] border border-line bg-surface p-3.5">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-xs font-semibold text-fg">
                  <Code2 className="size-3.5 text-muted" />
                  Backtester
                </span>
                <span className="text-[10.5px] font-medium text-muted">10 Presets</span>
              </div>
              <div className="mt-3 grid grid-cols-3 gap-2 rounded-[8px] border border-line bg-bg-soft/70 px-3 py-2 text-[10.5px]">
                <div>
                  <p className="text-muted">Presets</p>
                  <p className="mt-0.5 text-xs font-semibold text-fg tabular-nums">10</p>
                </div>
                <div>
                  <p className="text-muted">Max Candles</p>
                  <p className="mt-0.5 text-xs font-semibold text-fg tabular-nums">1,000</p>
                </div>
                <div>
                  <p className="text-muted">Holdout Split</p>
                  <p className="mt-0.5 text-xs font-semibold text-fg tabular-nums">70 / 30</p>
                </div>
              </div>
              <div className="mt-3 flex flex-wrap gap-1.5 text-[10.5px]">
                <span className="rounded-[7px] border border-line bg-bg-soft px-2.5 py-1 font-medium text-fg">
                  Open Backtester
                </span>
                <span className="rounded-[7px] border border-line bg-bg-soft px-2.5 py-1 font-medium text-fg">
                  Strategies
                </span>
              </div>
            </div>
          </div>

          {/* Executed Transactions Preview Table */}
          <div className="overflow-hidden rounded-[12px] border border-line bg-surface">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-2.5">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-fg">Executed Transactions</span>
                <span className="rounded-full bg-bg-soft px-2 py-0.5 text-[10px] font-semibold text-muted tabular-nums">
                  131
                </span>
              </div>
              <div className="flex items-center gap-1 text-[10px]">
                <span className="rounded-full bg-accent px-2.5 py-0.5 font-medium text-accent-ink">
                  All
                </span>
                <span className="rounded-full px-2 py-0.5 text-muted">Swaps</span>
                <span className="rounded-full px-2 py-0.5 text-muted">Policies</span>
                <span className="rounded-full px-2 py-0.5 text-muted">Blocked</span>
              </div>
            </div>

            <div className="divide-y divide-line text-[11px]">
              {MOCK_ROWS.map((row, idx) => (
                <div
                  key={idx}
                  className="grid grid-cols-12 items-center gap-2 px-4 py-2"
                >
                  <div className="col-span-4 flex items-center gap-1.5 truncate sm:col-span-3">
                    {row.blocked ? (
                      <ShieldAlert className="size-3.5 shrink-0 text-danger" />
                    ) : (
                      <CheckCircle2 className="size-3.5 shrink-0 text-success" />
                    )}
                    <span className="truncate font-medium text-fg">{row.type}</span>
                  </div>
                  <div className="col-span-4 hidden truncate text-muted sm:block">
                    {row.route}
                  </div>
                  <div className="col-span-3 text-right font-medium text-fg tabular-nums sm:col-span-1">
                    {row.notional}
                  </div>
                  <div className="col-span-3 flex justify-end sm:col-span-2">
                    <span
                      className={
                        row.statusTone === "danger"
                          ? "rounded-full bg-danger-bg px-2 py-0.5 text-[10px] font-semibold text-danger"
                          : row.statusTone === "info"
                          ? "rounded-full bg-info-bg px-2 py-0.5 text-[10px] font-semibold text-info"
                          : "rounded-full bg-success-bg px-2 py-0.5 text-[10px] font-semibold text-success"
                      }
                    >
                      {row.status}
                    </span>
                  </div>
                  <div className="col-span-2 text-right tabular-nums">
                    <span
                      className={
                        row.tx === "Offchain"
                          ? "text-muted"
                          : "font-medium text-accent-text"
                      }
                    >
                      {row.tx}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
