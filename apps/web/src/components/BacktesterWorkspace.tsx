"use client";

import { BadgeCheck, Code2, FlaskConical } from "lucide-react";
import type {
  BasisSnapshot,
  OhlcvBar,
  StrategyPassportRecord,
  XStockPoolConfig,
} from "@temper/core";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/motion/tabs";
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
  return (
    <Tabs defaultValue={initialTab} sound variant="segment" className="space-y-4">
      <div className="flex justify-center">
        <TabsList className="inline-flex flex-wrap rounded-2xl p-1">
          <TabsTrigger value="ide" className="gap-1.5 px-4 py-1.5 text-xs">
            <FlaskConical className="size-3.5" aria-hidden="true" />
            Pine IDE &amp; Replay
          </TabsTrigger>
          <TabsTrigger value="strategies" className="gap-1.5 px-4 py-1.5 text-xs">
            <Code2 className="size-3.5" aria-hidden="true" />
            Strategies
            <span className="rounded-full bg-surface-2 px-1.5 py-0.5 text-[10px] font-medium text-muted">
              {strategyRows.length}
            </span>
          </TabsTrigger>
          <TabsTrigger value="passports" className="gap-1.5 px-4 py-1.5 text-xs">
            <BadgeCheck className="size-3.5" aria-hidden="true" />
            Passports
            <span className="rounded-full bg-surface-2 px-1.5 py-0.5 text-[10px] font-medium text-muted">
              {passports.length}
            </span>
          </TabsTrigger>
        </TabsList>
      </div>

      <TabsContent value="ide">
        <PineTerminal
          pools={pools}
          initialPoolAddress={initialPoolAddress}
          initialBars={initialBars}
          initialBasis={initialBasis}
          headerKpis={{ verifiedPoolCount }}
        />
      </TabsContent>

      <TabsContent value="strategies">
        <SectionCard
          icon={Code2}
          title="Preset Strategy Registry"
          description="Built-in Pine Script presets pre-audited by Temper's static AST linter with deterministic SHA-256 digests. Click any row to inspect diagnostics."
        >
          <StrategiesTable rows={strategyRows} />
        </SectionCard>
      </TabsContent>

      <TabsContent value="passports">
        <SectionCard
          icon={BadgeCheck}
          title="Verified Strategy Passports & Solana Blinks"
          description="Public verification records binding a Pine Script SHA-256 digest to its 7-Point Preflight Gate verdict and onchain SPL Memo v2 receipt."
        >
          <PassportsTable passports={passports} />
        </SectionCard>
      </TabsContent>
    </Tabs>
  );
}
