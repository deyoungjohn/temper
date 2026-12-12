"use client";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  Activity,
  Bot,
  Layers,
  Lock,
  ShieldAlert,
  ShieldCheck,
  Upload,
} from "lucide-react";
import type { GatePass, OhlcvTimeframe, XStockPoolConfig } from "@temper/core";
import { lintPineScript } from "@temper/core/linter";
import { PINE_PRESETS } from "@temper/core/pine";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/motion/tabs";
import { MorphSelect } from "@/components/motion/morph-select";
import { DeployLiveBotPanel } from "@/components/DeployLiveBotPanel";
import { MarketsWorkspaceTabs } from "@/components/MarketsWorkspaceTabs";
import { FirewallWorkbench } from "@/components/shell/firewall-workbench";
import { SectionCard } from "@/components/shell/section-card";
import { playTabTick } from "@/lib/sound";

export type TerminalTabKey = "trading" | "markets" | "firewall";

interface TerminalWorkspaceProps {
  initialTab: TerminalTabKey;
  pools: XStockPoolConfig[];
  defaultPool: XStockPoolConfig;
  validScriptSha256: string;
  thresholdsFingerprint: string;
  signedGatePasses: Record<string, GatePass>;
  signedExpiredGatePasses: Record<string, GatePass>;
  signedEditedShaGatePasses: Record<string, GatePass>;
}

const TIMEFRAMES: OhlcvTimeframe[] = ["15m", "1h", "1d"];

export function TerminalWorkspace({
  initialTab,
  pools,
  defaultPool,
  validScriptSha256,
  thresholdsFingerprint,
  signedGatePasses,
  signedExpiredGatePasses,
  signedEditedShaGatePasses,
}: TerminalWorkspaceProps) {
  const [selectedPoolAddress, setSelectedPoolAddress] = useState(
    defaultPool.poolAddress
  );
  const [selectedPresetId, setSelectedPresetId] = useState(
    PINE_PRESETS[1]?.id ?? PINE_PRESETS[0]!.id
  );
  const [source, setSource] = useState(
    PINE_PRESETS[1]?.source ?? PINE_PRESETS[0]!.source
  );
  const [strategyName, setStrategyName] = useState(
    PINE_PRESETS[1]?.name ?? PINE_PRESETS[0]!.name
  );
  const [timeframe, setTimeframe] = useState<OhlcvTimeframe>("1h");
  const [uploadedName, setUploadedName] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const selectedPool = useMemo(
    () =>
      pools.find((p) => p.poolAddress === selectedPoolAddress) ?? defaultPool,
    [pools, selectedPoolAddress, defaultPool]
  );

  const lintReport = useMemo(() => lintPineScript(source), [source]);

  const handlePresetChange = (presetId: string) => {
    const match = PINE_PRESETS.find((p) => p.id === presetId);
    if (!match) return;
    setSelectedPresetId(match.id);
    setSource(match.source);
    setStrategyName(match.name);
    setUploadedName(null);
  };

  const handleImportPine = async (file: File | null) => {
    if (!file) return;
    const text = await file.text();
    if (!text.trim()) return;
    setSource(text);
    setStrategyName(file.name.replace(/\.(pine|txt)$/i, ""));
    setUploadedName(file.name);
  };

  return (
    <Tabs defaultValue={initialTab} sound variant="segment" className="space-y-4">
      <div className="flex justify-center">
        <TabsList className="inline-flex flex-wrap rounded-2xl p-1">
          <TabsTrigger value="trading" className="gap-1.5 px-4 py-1.5 text-xs">
            <Bot className="size-3.5" aria-hidden="true" />
            Automated Trading
          </TabsTrigger>
          <TabsTrigger value="markets" className="gap-1.5 px-4 py-1.5 text-xs">
            <Layers className="size-3.5" aria-hidden="true" />
            Equity Markets
            <span className="rounded-full bg-surface-2 px-1.5 py-0.5 text-[10px] font-medium text-muted">
              {pools.length}
            </span>
          </TabsTrigger>
          <TabsTrigger value="firewall" className="gap-1.5 px-4 py-1.5 text-xs">
            <Lock className="size-3.5" aria-hidden="true" />
            Risk Firewall
          </TabsTrigger>
        </TabsList>
      </div>

      {/* Tab 1: Automated Trading */}
      <TabsContent value="trading" className="space-y-4">
        <div className="rounded-card border border-line bg-surface p-4 shadow-card sm:p-5">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
            <div className="grid flex-1 grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-[11px] font-medium uppercase tracking-wider text-muted">
                  Target Equity Pool
                </label>
                <MorphSelect
                  value={selectedPool.poolAddress}
                  onValueChange={setSelectedPoolAddress}
                  options={pools.map((p) => ({
                    value: p.poolAddress,
                    label: `${p.pairLabel} (${p.issuer ?? "xStocks"})`,
                  }))}
                />
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-medium uppercase tracking-wider text-muted">
                  Pine Strategy Preset
                </label>
                <MorphSelect
                  value={selectedPresetId}
                  onValueChange={handlePresetChange}
                  options={PINE_PRESETS.map((p) => ({
                    value: p.id,
                    label: p.name,
                  }))}
                />
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-medium uppercase tracking-wider text-muted">
                  Candle Timeframe
                </label>
                <div className="inline-flex h-9 w-full rounded-control border border-line bg-surface-2/60 p-0.5">
                  {TIMEFRAMES.map((tf) => (
                    <button
                      key={tf}
                      type="button"
                      onClick={() => {
                        playTabTick();
                        setTimeframe(tf);
                      }}
                      className={`flex-1 rounded-[7px] text-xs font-medium transition-colors ${
                        timeframe === tf
                          ? "bg-surface text-fg shadow-sm"
                          : "text-muted hover:text-fg"
                      }`}
                    >
                      {tf}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept=".pine,.txt"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0] ?? null;
                  void handleImportPine(f);
                  e.target.value = "";
                }}
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex h-9 items-center gap-1.5 rounded-control border border-line bg-surface-2 px-3 text-xs font-medium text-fg transition-colors hover:bg-surface"
              >
                <Upload className="size-3.5 text-muted" aria-hidden="true" />
                {uploadedName ? uploadedName : "Upload .pine"}
              </button>

              <Link
                href={`/app/backtester?pool=${encodeURIComponent(selectedPool.poolAddress)}`}
                className="inline-flex h-9 items-center gap-1.5 rounded-control border border-line bg-surface-2 px-3 text-xs font-medium text-fg transition-colors hover:bg-surface"
              >
                <Activity className="size-3.5 text-accent" aria-hidden="true" />
                Replay in Backtester
              </Link>
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3 text-xs">
            <span className="inline-flex items-center gap-1.5 text-muted">
              {lintReport.errorCount > 0 ? (
                <>
                  <ShieldAlert className="size-3.5 text-danger" aria-hidden="true" />
                  <span className="text-danger">
                    {lintReport.errorCount} static risk error detected — fix in Backtester before deploying.
                  </span>
                </>
              ) : (
                <>
                  <ShieldCheck className="size-3.5 text-success" aria-hidden="true" />
                  <span>
                    Static risk audit passed for <strong className="text-fg">{strategyName}</strong> ({selectedPool.pairLabel}).
                  </span>
                </>
              )}
            </span>
            <span className="text-[11px] text-muted">
              Non-custodial onchain Policy PDA · SOL or USDC funding
            </span>
          </div>
        </div>

        <DeployLiveBotPanel
          source={source}
          strategyName={strategyName}
          ticker={selectedPool.ticker}
          poolAddress={selectedPool.poolAddress}
          timeframe={timeframe}
          gateEval={null}
          scriptEditedSincePass={false}
          lintBlocked={lintReport.errorCount > 0}
        />
      </TabsContent>

      {/* Tab 2: Equity Markets */}
      <TabsContent value="markets">
        <MarketsWorkspaceTabs pools={pools} defaultPool={defaultPool} />
      </TabsContent>

      {/* Tab 3: Risk Firewall */}
      <TabsContent value="firewall">
        <SectionCard
          icon={Lock}
          title="Interactive Pre-Trade Risk Firewall Workbench"
          description="Stress-test Temper's deterministic pre-trade policy engine against custom notional, basis spread, TVL, daily kill-switch, and Gate Pass states."
        >
          <FirewallWorkbench
            pools={pools}
            validScriptSha256={validScriptSha256}
            thresholdsFingerprint={thresholdsFingerprint}
            signedGatePasses={signedGatePasses}
            signedExpiredGatePasses={signedExpiredGatePasses}
            signedEditedShaGatePasses={signedEditedShaGatePasses}
          />
        </SectionCard>
      </TabsContent>
    </Tabs>
  );
}
