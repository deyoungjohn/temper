"use client";

import { BadgeCheck, Code2, FlaskConical } from "lucide-react";
import type {
  BasisSnapshot,
  OhlcvBar,
  StrategyPassportRecord,
  XStockPoolConfig,
} from "@temper/core";
import { MorphingTabs, type MorphingTabsItem } from "@/components/motion/morphing-tabs";
import { PineTerminal } from "@/components/PineTerminal";
import { SectionCard } from "@/components/shell/section-card";
import {
  StrategiesTable,
  type StrategyRegistryRow,
} from "@/components/shell/strategies-table";
import { PassportsTable } from "@/components/shell/passports-table";

export type BacktesterTabKey = "ide" | "strategies" | "passports";

interface BacktesterWorkspaceProps {
  initialTab: BacktesterTabKey;
  pools: XStockPoolConfig[];
  initialPoolAddress: string;
  initialBars: OhlcvBar[];
  initialBasis: BasisSnapshot;
  verifiedPoolCount: number;
  strategyRows: StrategyRegistryRow[];
  passports: StrategyPassportRecord[];
}

export function BacktesterWorkspace({
  initialTab,
  pools,
  initialPoolAddress,
  initialBars,
  initialBasis,
  verifiedPoolCount,
  strategyRows,
  passports,
}: BacktesterWorkspaceProps) {
  const userPassportsCount = passports.filter((p) => !p.seeded).length;

  const tabItems: MorphingTabsItem[] = [
    {
      id: "ide",
      label: "Pine IDE & Replay",
      icon: <FlaskConical className="size-3.5" aria-hidden="true" />,
      content: (
        <PineTerminal
          pools={pools}
          initialPoolAddress={initialPoolAddress}
          initialBars={initialBars}
          initialBasis={initialBasis}
          headerKpis={{ verifiedPoolCount }}
        />
      ),
    },
    {
      id: "strategies",
      label: "Strategies",
      icon: <Code2 className="size-3.5" aria-hidden="true" />,
      badge: strategyRows.length,
      content: (
        <SectionCard
          icon={Code2}
          title="Preset Strategy Registry"
          description="Built-in Pine Script presets pre-audited by Temper's static AST linter with deterministic SHA-256 digests. Click any row to inspect diagnostics."
        >
          <StrategiesTable rows={strategyRows} />
        </SectionCard>
      ),
    },
    {
      id: "passports",
      label: "Passports",
      icon: <BadgeCheck className="size-3.5" aria-hidden="true" />,
      badge: userPassportsCount,
      content: (
        <SectionCard
          icon={BadgeCheck}
          title="Verified Strategy Passports & Solana Blinks"
          description="Public verification records binding a Pine Script SHA-256 digest to its 7-Point Preflight Gate verdict and onchain SPL Memo v2 receipt."
        >
          <PassportsTable passports={passports} />
        </SectionCard>
      ),
    },
  ];

  return (
    <MorphingTabs
      items={tabItems}
      defaultValue={initialTab}
      ariaLabel="Backtester sections"
      sound
    />
  );
}
