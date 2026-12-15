"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Tabs, TabsList, TabsTrigger } from "@/components/motion/tabs";
import {
  Activity,
  Bot,
  FileCode2,
  Layers,
  Lock,
  ShieldAlert,
  ShieldCheck,
  Upload,
} from "lucide-react";
import type { GatePass, OhlcvTimeframe, XStockPoolConfig } from "@temper/core";
import { lintPineScript } from "@temper/core/linter";
import { PINE_PRESETS, extractPineLeverHints } from "@temper/core/pine";

const TERMINAL_PRESET_ORDER = [
  "nvdax-5m-dca-test",
  "nvdax-5m-sell-test",
  "xsodus-supertrend-v6",
  "xsodus-logistic-regression",
  "us-session-ema-rsi-momentum",
  "micro-live-rsi5-reversion",
  "us-session-guarded",
  "nvdax-hourly-dca",
  "nasdaq-ema-naive",
  "lookahead-trap",
] as const;

const ORDERED_TERMINAL_PRESETS = [...PINE_PRESETS].sort((a, b) => {
  const ai = TERMINAL_PRESET_ORDER.indexOf(a.id as (typeof TERMINAL_PRESET_ORDER)[number]);
  const bi = TERMINAL_PRESET_ORDER.indexOf(b.id as (typeof TERMINAL_PRESET_ORDER)[number]);
  return (ai === -1 ? 999 : ai) - (bi === -1 ? 999 : bi);
});

import { MorphingTabs, type MorphingTabsItem } from "@/components/motion/morphing-tabs";
import { MorphSelect } from "@/components/motion/morph-select";
import { DeployLiveBotPanel } from "@/components/DeployLiveBotPanel";
import { MarketsWorkspaceTabs } from "@/components/MarketsWorkspaceTabs";
import { FirewallWorkbench } from "@/components/shell/firewall-workbench";
import { SectionCard } from "@/components/shell/section-card";
import { validatePineUploadFile } from "@/lib/pine-file-validation";
import { playTabTick } from "@/lib/sound";
import {
  CUSTOM_PINE_PRESET_ID,
  getTerminalMemory,
  queueBacktesterReplay,
  setTerminalMemory,
} from "@/lib/workspace-memory";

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

const TIMEFRAMES: OhlcvTimeframe[] = ["5m", "15m", "1h", "1d"];
const EMPTY_PRESET_VALUE = "__none__";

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
  const router = useRouter();
  const initialMemory = useRef(getTerminalMemory()).current;

  const [selectedPoolAddress, setSelectedPoolAddress] = useState<string>(() => {
    if (
      initialMemory?.poolAddress &&
      pools.some((p) => p.poolAddress === initialMemory.poolAddress)
    ) {
      return initialMemory.poolAddress;
    }
    return defaultPool.poolAddress;
  });
  const [selectedPresetId, setSelectedPresetId] = useState<string>(() => {
    if (
      initialMemory?.presetId &&
      (initialMemory.presetId === EMPTY_PRESET_VALUE ||
        PINE_PRESETS.some((p) => p.id === initialMemory.presetId))
    ) {
      return initialMemory.presetId;
    }
    return EMPTY_PRESET_VALUE;
  });
  const [source, setSource] = useState<string>(() => initialMemory?.source ?? "");
  const [strategyName, setStrategyName] = useState<string>(
    () => initialMemory?.strategyName ?? ""
  );
  const [timeframe, setTimeframe] = useState<OhlcvTimeframe>(
    () => initialMemory?.timeframe ?? "1h"
  );
  const [uploadedName, setUploadedName] = useState<string | null>(
    () => initialMemory?.uploadedName ?? null
  );
  const [presetSyncVersion, setPresetSyncVersion] = useState(0);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Persist terminal script & settings in client memory across route switches until page reload
  useEffect(() => {
    setTerminalMemory({
      poolAddress: selectedPoolAddress,
      timeframe,
      presetId: selectedPresetId,
      source,
      strategyName,
      uploadedName,
    });
  }, [selectedPoolAddress, timeframe, selectedPresetId, source, strategyName, uploadedName]);

  const selectedPool = useMemo(
    () =>
      pools.find((p) => p.poolAddress === selectedPoolAddress) ?? defaultPool,
    [pools, selectedPoolAddress, defaultPool]
  );

  const hasScript = source.trim().length > 0;
  const lintReport = useMemo(
    () => (hasScript ? lintPineScript(source) : null),
    [hasScript, source]
  );

  const handlePresetChange = (presetId: string) => {
    setUploadError(null);
    if (presetId === EMPTY_PRESET_VALUE) {
      setSelectedPresetId(EMPTY_PRESET_VALUE);
      setSource("");
      setStrategyName("");
      setUploadedName(null);
      return;
    }
    const match = PINE_PRESETS.find((p) => p.id === presetId);
    if (!match) return;
    setSelectedPresetId(match.id);
    setSource(match.source);
    setStrategyName(match.name);
    setUploadedName(null);
    setPresetSyncVersion((v) => v + 1);
    if (match.recommendedTimeframe) {
      setTimeframe(match.recommendedTimeframe);
    }
  };

  const handleImportPine = async (file: File | null) => {
    setUploadError(null);
    const result = await validatePineUploadFile(file);
    if (!result.ok || !result.content || !result.fileName) {
      setUploadError(result.error ?? "Invalid .pine file.");
      return;
    }
    playTabTick();
    const hints = extractPineLeverHints(result.content);
    setSource(result.content);
    setStrategyName(result.fileName.replace(/\.pine$/i, ""));
    setUploadedName(result.fileName);
    setSelectedPresetId(EMPTY_PRESET_VALUE);
    if (hints.timeframeHint) {
      setTimeframe(hints.timeframeHint);
    }
    setPresetSyncVersion((v) => v + 1);
  };

  const handleReplayInBacktester = () => {
    playTabTick();
    if (hasScript) {
      const isCustom =
        Boolean(uploadedName) ||
        selectedPresetId === EMPTY_PRESET_VALUE ||
        !PINE_PRESETS.some((p) => p.id === selectedPresetId);
      queueBacktesterReplay({
        poolAddress: selectedPool.poolAddress,
        timeframe,
        presetId: isCustom ? CUSTOM_PINE_PRESET_ID : selectedPresetId,
        source,
        customName: isCustom
          ? (uploadedName ?? strategyName ?? "Custom Pine Script").replace(/\.(pine|txt)$/i, "")
          : null,
        autoPlay: true,
      });
    }
    router.push(`/app/backtester?pool=${encodeURIComponent(selectedPool.poolAddress)}`);
  };

  const tabItems: MorphingTabsItem[] = [
    {
      id: "trading",
      label: "Automated Trading",
      icon: <Bot className="size-3.5" aria-hidden="true" />,
      content: (
        <div className="space-y-4">
          <div className="rounded-card border border-line bg-bg-soft/60 p-4 sm:p-5">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
              <div className="grid flex-1 grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-muted">
                    Target equity pool
                  </label>
                  <MorphSelect
                    value={selectedPool.poolAddress}
                    onValueChange={setSelectedPoolAddress}
                    placeholder="Target equity pool"
                    className="w-full"
                    options={pools.map((p) => ({
                      value: p.poolAddress,
                      label: `${p.pairLabel} (${p.issuer ?? "xStocks"})`,
                    }))}
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-muted">
                    Pine strategy preset
                  </label>
                  <MorphSelect
                    value={selectedPresetId}
                    onValueChange={handlePresetChange}
                    placeholder="Pine strategy preset"
                    className="w-full"
                    options={[
                      {
                        value: EMPTY_PRESET_VALUE,
                        label: uploadedName
                          ? `Uploaded: ${uploadedName}`
                          : "Select preset or upload .pine",
                      },
                      ...ORDERED_TERMINAL_PRESETS.map((p) => ({
                        value: p.id,
                        label: p.name,
                      })),
                    ]}
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-muted">
                    Candle timeframe
                  </label>
                  <Tabs
                    sound
                    variant="segment"
                    value={timeframe}
                    onValueChange={(tf) => setTimeframe(tf as OhlcvTimeframe)}
                    className="w-full"
                  >
                    <TabsList className="flex h-9 w-full items-center">
                      {TIMEFRAMES.map((tf) => (
                        <TabsTrigger
                          key={tf}
                          value={tf}
                          className="h-full flex-1 px-2 text-xs"
                        >
                          {tf}
                        </TabsTrigger>
                      ))}
                    </TabsList>
                  </Tabs>
                </div>
              </div>

              <div className="grid w-full grid-cols-2 gap-2 lg:flex lg:w-auto lg:items-center">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".pine"
                  aria-label="Upload Pine Script file"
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
                  className={`inline-flex h-9 w-full items-center justify-center gap-1.5 truncate rounded-control px-3 text-xs font-medium transition-colors lg:w-auto ${
                    hasScript
                      ? "border border-line bg-surface-2 text-fg hover:bg-surface"
                      : "bg-accent text-accent-ink hover:bg-accent-hover"
                  }`}
                >
                  <Upload className="size-3.5 shrink-0" aria-hidden="true" />
                  <span className="truncate">{uploadedName ? uploadedName : "Upload .pine"}</span>
                </button>

                <button
                  type="button"
                  onClick={handleReplayInBacktester}
                  className="inline-flex h-9 w-full items-center justify-center gap-1.5 truncate rounded-control border border-line bg-surface-2 px-3 text-xs font-medium text-fg transition-colors hover:bg-surface lg:w-auto"
                >
                  <Activity className="size-3.5 shrink-0 text-accent" aria-hidden="true" />
                  <span className="truncate">Replay in Backtester</span>
                </button>
              </div>
            </div>

            {uploadError ? (
              <div className="mt-3 flex items-center gap-2 rounded-control border border-danger/30 bg-danger-bg px-3 py-2 text-xs text-danger">
                <ShieldAlert className="size-3.5 shrink-0" aria-hidden="true" />
                <span>{uploadError}</span>
              </div>
            ) : null}

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3 text-xs">
              <span className="inline-flex items-center gap-1.5 text-muted">
                {!hasScript ? (
                  <>
                    <FileCode2 className="size-3.5 text-warn" aria-hidden="true" />
                    <span className="text-warn">
                      Upload a valid .pine script or choose a strategy preset above before deploying a bot.
                    </span>
                  </>
                ) : lintReport && lintReport.errorCount > 0 ? (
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
            presetId={selectedPresetId}
            presetSyncVersion={presetSyncVersion}
            ticker={selectedPool.ticker}
            poolAddress={selectedPool.poolAddress}
            timeframe={timeframe}
            gateEval={null}
            scriptEditedSincePass={false}
            lintBlocked={!hasScript || Boolean(lintReport && lintReport.errorCount > 0)}
          />
        </div>
      ),
    },
    {
      id: "markets",
      label: "Equity Markets",
      icon: <Layers className="size-3.5" aria-hidden="true" />,
      badge: pools.length,
      content: <MarketsWorkspaceTabs pools={pools} defaultPool={defaultPool} />,
    },
    {
      id: "firewall",
      label: "Risk Firewall",
      icon: <Lock className="size-3.5" aria-hidden="true" />,
      content: (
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
      ),
    },
  ];

  return (
    <MorphingTabs
      items={tabItems}
      defaultValue={initialTab}
      ariaLabel="Terminal sections"
      sound
    />
  );
}
