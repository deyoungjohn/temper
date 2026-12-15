"use client";

import { Activity, Layers } from "lucide-react";
import type { XStockPoolConfig } from "@temper/core";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/motion/tabs";
import { ClmmDepthPanel } from "@/components/ClmmDepthPanel";
import { MarketsTable } from "@/components/shell/markets-table";
import { SectionCard } from "@/components/shell/section-card";
import { InfoTooltip, LearnMoreTrigger } from "@/components/ui/learn-more";

export function MarketsWorkspaceTabs({
  pools,
  defaultPool,
}: {
  pools: XStockPoolConfig[];
  defaultPool: XStockPoolConfig;
}) {
  return (
    <Tabs defaultValue="depth" sound variant="segment" className="space-y-4">
      <div className="flex justify-center">
        <TabsList className="inline-flex rounded-2xl p-1">
          <TabsTrigger value="depth" className="gap-1.5 px-4 py-1.5 text-xs">
            <Activity className="size-3.5" aria-hidden="true" />
            CLMM Depth &amp; Auto-TWAP Sizer
          </TabsTrigger>
          <TabsTrigger value="universe" className="gap-1.5 px-4 py-1.5 text-xs">
            <Layers className="size-3.5" aria-hidden="true" />
            Curated Equities
            <span className="rounded-full bg-surface-2 px-1.5 py-0.5 text-[10px] font-medium text-muted">
              {pools.length}
            </span>
          </TabsTrigger>
        </TabsList>
      </div>

      <TabsContent value="depth">
        <SectionCard
          icon={Activity}
          title="Interactive CLMM Depth & Auto-TWAP Sizer"
          description={`Switch across all ${pools.length} curated equity pools, drag order size and slippage cap levers, and inspect live Jupiter Swap V1 impact.`}
          action={
            <div className="inline-flex items-center gap-1.5">
              <InfoTooltip topicId="clmm-depth" align="right" />
              <LearnMoreTrigger topicId="clmm-depth" />
            </div>
          }
        >
          <ClmmDepthPanel
            poolAddress={defaultPool.poolAddress}
            ticker={defaultPool.ticker}
            pools={pools}
          />
        </SectionCard>
      </TabsContent>

      <TabsContent value="universe">
        <SectionCard
          icon={Layers}
          title="Curated Solana Tokenized Equities"
          description="Top on-chain tokenized equities across xStocks, Backpack Securities & PreStocks — 10 rows per page."
          action={
            <div className="inline-flex items-center gap-1.5">
              <InfoTooltip topicId="curated-equities" align="right" />
              <LearnMoreTrigger topicId="curated-equities" />
            </div>
          }
        >
          <MarketsTable pools={pools} />
        </SectionCard>
      </TabsContent>
    </Tabs>
  );
}
