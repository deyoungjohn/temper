"use client";

import Link from "next/link";

import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import type {
  CycleSimulationResult,
  GateEvaluationResult,
  OhlcvTimeframe,
  PublicLiveBotRecord,
} from "@temper/core";
import { detectPineLeverConflicts, extractPineLeverHints } from "@temper/core/pine";
import {
  AlertTriangle,
  Bot,
  ChevronDown,
  ExternalLink,
  Lock,
  Pause,
  Play,
  ShieldCheck,
  ShieldOff,
  Trash2,
  Sparkles,
  Wallet,
  Zap,
} from "lucide-react";
import { RangeSlider } from "@/components/motion/range-slider";
import { MotionPagination } from "@/components/motion/pagination";
import { AgentProgress } from "@/components/motion/agent-progress";
import { InfoTooltip, LearnMoreTrigger } from "@/components/ui/learn-more";
import { OverflowActions, type OverflowActionItem } from "@/components/ui/overflow-actions";
import { useToast } from "@/components/motion/animated-toast-stack";
import { CycleSimulationCanvas } from "@/components/CycleSimulationCanvas";
import { CopyableHash } from "@/components/ui/copyable-hash";
import { formatHumanDateTime } from "@/lib/ui-labels";
import { playTabTick } from "@/lib/sound";
import { useLocalStorageState } from "@/lib/use-local-state";
import { useSolanaWallet } from "@/components/wallet/wallet-provider";

interface WorkerPublicConfig {
  programId: string;
  delegatePubkey: string;
  oraclePubkey: string;
  liveExecutionEnabled: boolean;
  rpcClusterLabel: string;
}

interface DeployLiveBotPanelProps {
  source: string;
  strategyName: string;
  presetId?: string;
  presetSyncVersion?: number;
  ticker: string;
  poolAddress: string;
  timeframe: OhlcvTimeframe;
  gateEval: GateEvaluationResult | null;
  scriptEditedSincePass: boolean;
  lintBlocked: boolean;
}

export function DeployLiveBotPanel({
  source,
  strategyName,
  presetId,
  presetSyncVersion = 0,
  ticker,
  poolAddress,
  timeframe,
  gateEval,
  scriptEditedSincePass,
  lintBlocked,
}: DeployLiveBotPanelProps) {
  const [bots, setBots] = useState<PublicLiveBotRecord[]>([]);
  const [config, setConfig] = useState<WorkerPublicConfig | null>(null);
  const [loadingBots, setLoadingBots] = useState(true);
  const [sessionAuthenticated, setSessionAuthenticated] = useState(true);
  const [verifyingSession, setVerifyingSession] = useState(false);
  const [botsPage, setBotsPage] = useState(1);

  const {
    publicKey: connectedWallet,
    walletIcon,
    sessionWallet,
    openWalletSheet,
    ensureAuthenticatedSession,
    signAndSendBase64Transaction,
  } = useSolanaWallet();
  const [walletAddress, setWalletAddress] = useState<string>("");

  useEffect(() => {
    if (connectedWallet) {
      setWalletAddress(connectedWallet);
    }
  }, [connectedWallet]);
  const [fundingAsset, setFundingAsset] = useLocalStorageState<"SOL" | "USDC">(
    "temper:ui:bot:fundingAsset",
    "SOL",
    (v): v is "SOL" | "USDC" => v === "SOL" || v === "USDC"
  );
  const [executionMode, setExecutionMode] = useLocalStorageState<"LIVE" | "PAPER">(
    "temper:ui:bot:executionMode",
    "LIVE",
    (v): v is "LIVE" | "PAPER" => v === "LIVE" || v === "PAPER"
  );
  const [orderUsd, setOrderUsd] = useLocalStorageState<number>(
    "temper:ui:bot:orderUsd",
    10,
    (v): v is number => typeof v === "number" && Number.isFinite(v) && v >= 0.5 && v <= 10_000
  );
  const [dailySpendCapUsd, setDailySpendCapUsd] = useLocalStorageState<number>(
    "temper:ui:bot:dailySpendCapUsd",
    50,
    (v): v is number => typeof v === "number" && Number.isFinite(v) && v >= 0.5 && v <= 100_000
  );
  const [maxBasisBps, setMaxBasisBps] = useLocalStorageState<number>(
    "temper:ui:bot:maxBasisBps",
    75,
    (v): v is number => typeof v === "number" && Number.isFinite(v) && v >= 10 && v <= 500
  );
  const [maxDrawdownPct, setMaxDrawdownPct] = useLocalStorageState<number>(
    "temper:ui:bot:maxDrawdownPct",
    10,
    (v): v is number => typeof v === "number" && Number.isFinite(v) && v >= 1 && v <= 50
  );

  // Direct numeric text inputs synced with the sliders (allows precise typing + strict client validation)
  const [orderUsdDraft, setOrderUsdDraft] = useState<string>(() => String(orderUsd));
  const [dailyCapDraft, setDailyCapDraft] = useState<string>(() => String(dailySpendCapUsd));
  const [maxBasisDraft, setMaxBasisDraft] = useState<string>(() => String(maxBasisBps));
  const [maxDrawdownDraft, setMaxDrawdownDraft] = useState<string>(() => String(maxDrawdownPct));

  useEffect(() => {
    setOrderUsdDraft((prev) => {
      const parsed = Number(prev);
      return Number.isFinite(parsed) && Math.abs(parsed - orderUsd) < 1e-6 ? prev : String(orderUsd);
    });
  }, [orderUsd]);

  useEffect(() => {
    setDailyCapDraft((prev) => {
      const parsed = Number(prev);
      return Number.isFinite(parsed) && Math.abs(parsed - dailySpendCapUsd) < 1e-6
        ? prev
        : String(dailySpendCapUsd);
    });
  }, [dailySpendCapUsd]);

  useEffect(() => {
    setMaxBasisDraft((prev) => {
      const parsed = Number(prev);
      return Number.isFinite(parsed) && parsed === maxBasisBps ? prev : String(maxBasisBps);
    });
  }, [maxBasisBps]);

  useEffect(() => {
    setMaxDrawdownDraft((prev) => {
      const parsed = Number(prev);
      return Number.isFinite(parsed) && Math.abs(parsed - maxDrawdownPct) < 1e-6
        ? prev
        : String(maxDrawdownPct);
    });
  }, [maxDrawdownPct]);

  const fieldErrors = useMemo(() => {
    const parseVal = (raw: string) => {
      const trimmed = raw.trim();
      if (!trimmed) return Number.NaN;
      return Number(trimmed);
    };
    const o = parseVal(orderUsdDraft);
    const c = parseVal(dailyCapDraft);
    const b = parseVal(maxBasisDraft);
    const d = parseVal(maxDrawdownDraft);

    const orderErr = !Number.isFinite(o)
      ? "Enter a valid dollar amount ($0.50 – $10,000)."
      : o < 0.5 || o > 10_000
      ? "Per-order size must be between $0.50 and $10,000."
      : null;

    const capErr = !Number.isFinite(c)
      ? "Enter a valid dollar cap ($0.50 – $100,000)."
      : c < 0.5 || c > 100_000
      ? "24h daily spend cap must be between $0.50 and $100,000."
      : null;

    const basisErr = !Number.isFinite(b) || !Number.isInteger(b)
      ? "Enter a whole number of bps (10 – 500)."
      : b < 10 || b > 500
      ? "Basis spread cap must be between 10 and 500 bps."
      : null;

    const drawdownErr = !Number.isFinite(d)
      ? "Enter a valid percentage (1% – 50%)."
      : d < 1 || d > 50
      ? "Max drawdown kill switch must be between 1% and 50%."
      : null;

    return {
      orderErr,
      capErr,
      basisErr,
      drawdownErr,
      hasAny: Boolean(orderErr || capErr || basisErr || drawdownErr),
    };
  }, [orderUsdDraft, dailyCapDraft, maxBasisDraft, maxDrawdownDraft]);
  const [tradeDirection, setTradeDirection] = useLocalStorageState<"AUTO" | "BUY" | "SELL">(
    "temper:ui:bot:tradeDirection",
    "AUTO",
    (v): v is "AUTO" | "BUY" | "SELL" => v === "AUTO" || v === "BUY" || v === "SELL"
  );
  const [freqUnit, setFreqUnit] = useLocalStorageState<"candle" | "secs" | "mins" | "hours">(
    "temper:ui:bot:freqUnit",
    "candle",
    (v): v is "candle" | "secs" | "mins" | "hours" =>
      v === "candle" || v === "secs" || v === "mins" || v === "hours"
  );
  const [freqValue, setFreqValue] = useLocalStorageState<number>(
    "temper:ui:bot:freqValue",
    60,
    (v): v is number => typeof v === "number" && Number.isFinite(v) && v >= 1 && v <= 3600
  );

  const computedFrequencySec =
    freqUnit === "candle"
      ? null
      : Math.min(
          86_400,
          Math.max(
            15,
            Math.round(
              freqValue * (freqUnit === "hours" ? 3600 : freqUnit === "mins" ? 60 : 1)
            )
          )
        );

  const formatFrequencyLabel = (sec: number | null | undefined, tf: string): string => {
    if (!sec || sec <= 0) return `${tf} candle`;
    if (sec >= 3600 && sec % 3600 === 0) return `Every ${sec / 3600}h`;
    if (sec >= 60 && sec % 60 === 0) return `Every ${sec / 60}m`;
    return `Every ${sec}s`;
  };

  // Auto-update all levers whenever the user selects a preset OR uploads a custom .pine script
  useEffect(() => {
    if (!presetSyncVersion) return;
    if (presetId && presetId !== "__none__") {
      if (presetId === "nvdax-5m-dca-test") {
        setTradeDirection("BUY");
        setFreqUnit("mins");
        setFreqValue(5);
        setOrderUsd(0.5);
        setDailySpendCapUsd(2);
        setMaxBasisBps(75);
        setMaxDrawdownPct(10);
      } else if (presetId === "nvdax-5m-sell-test") {
        setTradeDirection("SELL");
        setFreqUnit("mins");
        setFreqValue(5);
        setOrderUsd(0.5);
        setDailySpendCapUsd(2);
        setMaxBasisBps(75);
        setMaxDrawdownPct(10);
      } else if (presetId === "nvdax-hourly-dca") {
        setTradeDirection("BUY");
        setFreqUnit("hours");
        setFreqValue(1);
        setOrderUsd(10);
        setDailySpendCapUsd(50);
        setMaxBasisBps(75);
        setMaxDrawdownPct(10);
      } else {
        // Two-way Pine strategy presets (e.g. US Session Guarded, EMA Crossover)
        setTradeDirection("AUTO");
        setFreqUnit("candle");
        setOrderUsd(10);
        setDailySpendCapUsd(50);
        setMaxBasisBps(75);
        setMaxDrawdownPct(10);
      }
      return;
    }

    if (source.trim().length > 0) {
      const hints = extractPineLeverHints(source);
      setTradeDirection(hints.tradeDirection);
      if (hints.frequencySecHint) {
        if (hints.frequencySecHint >= 3600 && hints.frequencySecHint % 3600 === 0) {
          setFreqUnit("hours");
          setFreqValue(hints.frequencySecHint / 3600);
        } else if (hints.frequencySecHint >= 60 && hints.frequencySecHint % 60 === 0) {
          setFreqUnit("mins");
          setFreqValue(hints.frequencySecHint / 60);
        } else {
          setFreqUnit("secs");
          setFreqValue(hints.frequencySecHint);
        }
      } else {
        setFreqUnit("candle");
      }
      if (hints.orderUsdHint !== null) {
        setOrderUsd(hints.orderUsdHint);
      }
      if (hints.maxDrawdownPctHint !== null) {
        setMaxDrawdownPct(hints.maxDrawdownPctHint);
      }
    }
  }, [
    presetSyncVersion,
    presetId,
    source,
    setTradeDirection,
    setFreqUnit,
    setFreqValue,
    setOrderUsd,
    setDailySpendCapUsd,
    setMaxBasisBps,
    setMaxDrawdownPct,
  ]);

  const leverConflicts = useMemo(() => {
    if (!source.trim()) return [];
    const hints = extractPineLeverHints(source);
    return detectPineLeverConflicts(hints, {
      tradeDirection,
      timeframe,
      frequencySec: computedFrequencySec,
    });
  }, [source, tradeDirection, timeframe, computedFrequencySec]);

  const assetLeverLabel =
    tradeDirection === "SELL"
      ? "Target Asset"
      : tradeDirection === "BUY"
      ? "Funding Asset"
      : "Settlement Asset";

  const [deploying, setDeploying] = useState(false);
  const [simulating, setSimulating] = useState(false);
  const [simulationResult, setSimulationResult] = useState<CycleSimulationResult | null>(null);
  const [busyBotId, setBusyBotId] = useState<string | null>(null);
  const toast = useToast();
  const [expandedBotIds, setExpandedBotIds] = useState<Record<string, boolean>>({});

  const preflightUnlocked = Boolean(gateEval?.passed && !scriptEditedSincePass);

  const fetchBots = useCallback(async () => {
    try {
      const res = await fetch("/api/bots");
      if (!res.ok) return;
      const data = (await res.json()) as {
        bots?: PublicLiveBotRecord[];
        authenticated?: boolean;
        wallet?: string | null;
        config?: WorkerPublicConfig;
      };
      const sessionMatchesConnected =
        Boolean(data.authenticated) &&
        (!connectedWallet || !data.wallet || data.wallet === connectedWallet);

      setSessionAuthenticated(sessionMatchesConnected);
      setBots(sessionMatchesConnected ? data.bots ?? [] : []);
      if (data.config) setConfig(data.config);
    } catch {
      // Keep existing state on transient network hiccup
    } finally {
      setLoadingBots(false);
    }
  }, [connectedWallet]);

  // Immediately clear stale bots if the user switches accounts in their wallet extension
  useEffect(() => {
    if (connectedWallet && sessionWallet && connectedWallet !== sessionWallet) {
      setBots([]);
      setSessionAuthenticated(false);
    }
    void fetchBots();
  }, [fetchBots, sessionWallet, connectedWallet]);

  const hasActiveBots = bots.some((b) => b.status === "ACTIVE");
  useEffect(() => {
    if (!hasActiveBots) return;
    const id = window.setInterval(() => {
      if (typeof document !== "undefined" && document.hidden) return;
      void fetchBots();
    }, 15_000);
    return () => window.clearInterval(id);
  }, [hasActiveBots, fetchBots]);

  const handleConnectWallet = () => {
    openWalletSheet();
  };

  const handleVerifySession = async () => {
    if (!connectedWallet) {
      openWalletSheet();
      return;
    }
    setVerifyingSession(true);
    try {
      const ok = await ensureAuthenticatedSession();
      if (ok) {
        setSessionAuthenticated(true);
        await fetchBots();
      }
    } finally {
      setVerifyingSession(false);
    }
  };

  const isSimpleMode = tradeDirection !== "AUTO";
  const effectiveSource =
    source.trim().length > 0
      ? source
      : `//@version=5\nstrategy("${ticker} ${tradeDirection === "SELL" ? "Scheduled Sell" : "Scheduled Buy"}", overlay=true)\nif barstate.isconfirmed\n    strategy.entry("${tradeDirection === "SELL" ? "Exit" : "Entry"}", ${tradeDirection === "SELL" ? "strategy.short" : "strategy.long"})\n`;
  const hasScript = effectiveSource.trim().length > 0;

  const resolveBotDisplayName = (): string => {
    const cadence = formatFrequencyLabel(computedFrequencySec, timeframe);
    const raw = strategyName.trim();
    const isGeneric =
      !raw ||
      presetId === "__none__" ||
      raw.toLowerCase().includes("no pine") ||
      raw.toLowerCase() === "simple";

    if (isGeneric) {
      const sideWord =
        tradeDirection === "SELL" ? "Sell" : tradeDirection === "BUY" ? "Buy" : "Auto";
      return `${ticker} ${sideWord} (${cadence})`.slice(0, 100);
    }

    let nextName = raw.replace(/^(NVDAx|AAPLx|MSFTx|TSLAx|METAx|AMZNx|GOOGLx)\b/i, ticker);

    if (tradeDirection === "SELL") {
      if (/\bDCA\b/i.test(nextName)) {
        nextName = nextName.replace(/\bDCA\b/gi, "Sell");
      } else if (/\bBuy\b/i.test(nextName)) {
        nextName = nextName.replace(/\bBuy\b/gi, "Sell");
      } else if (!/\bSell\b/i.test(nextName)) {
        nextName = `${nextName} · Sell`;
      }
    } else if (tradeDirection === "BUY") {
      if (/\bSell\b/i.test(nextName)) {
        nextName = nextName.replace(/\bSell\b/gi, "Buy");
      }
    }

    const hasTicker = nextName.toUpperCase().includes(ticker.toUpperCase());
    const finalName = hasTicker ? nextName : `${nextName} (${ticker})`;
    return finalName.slice(0, 100);
  };

  const handleSimulateCycle = async () => {
    if (fieldErrors.hasAny || orderUsd > dailySpendCapUsd) {
      toast.error("Fix the highlighted risk parameter values before simulating.");
      return;
    }
    playTabTick();
    setSimulating(true);
    try {
      const effectiveSource =
        source.trim().length >= 10
          ? source
          : tradeDirection === "SELL"
          ? `//@version=5\nstrategy("Simple ${ticker} Sell", overlay=true)\nif barstate.isconfirmed\n    strategy.entry("Sell", strategy.short)`
          : `//@version=5\nstrategy("Simple ${ticker} Buy", overlay=true)\nif barstate.isconfirmed\n    strategy.entry("Buy", strategy.long)`;

      const res = await fetch("/api/bots/simulate", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          poolAddress,
          timeframe,
          fundingAsset,
          tradeDirection,
          frequencySec: computedFrequencySec,
          orderUsd,
          dailySpendCapUsd,
          maxBasisBps,
          source: effectiveSource,
          ownerWallet: connectedWallet || walletAddress || null,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        simulation?: CycleSimulationResult;
        error?: string;
      };
      if (!res.ok || !json.simulation) {
        toast.error(json.error ?? "Unable to simulate this cycle right now.");
        return;
      }
      setSimulationResult(json.simulation);
    } catch {
      toast.error("Unable to simulate this cycle right now.");
    } finally {
      setSimulating(false);
    }
  };

  const handleDeployBot = async () => {
    if (deploying || (!isSimpleMode && lintBlocked) || !hasScript) return;
    if (fieldErrors.hasAny || orderUsd > dailySpendCapUsd) {
      toast.error("Fix the highlighted risk parameter values before deploying.");
      return;
    }
    playTabTick();

    const owner = (connectedWallet ?? walletAddress).trim();
    if (!owner) {
      openWalletSheet();
      return;
    }

    setDeploying(true);
    try {
      const authed = await ensureAuthenticatedSession();
      if (!authed) {
        toast.error("Sign the wallet ownership challenge to deploy an automated bot.");
        return;
      }
      const createRes = await fetch("/api/bots", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name: resolveBotDisplayName(),
          ownerWallet: owner,
          poolAddress,
          timeframe,
          fundingAsset,
          tradeDirection,
          frequencySec: computedFrequencySec,
          orderUsd,
          maxOrderUsd: Math.max(orderUsd, Number((orderUsd * 1.5).toFixed(2))),
          dailySpendCapUsd: Math.max(orderUsd, dailySpendCapUsd),
          maxBasisBps,
          maxDrawdownPct,
          executionMode,
          source: effectiveSource,
        }),
      });

      const created = (await createRes.json()) as {
        bot?: PublicLiveBotRecord;
        unsignedSetupTransaction?: string | null;
        error?: string;
      };

      if (!createRes.ok || !created.bot) {
        toast.error(
          created.error ?? "Unable to deploy automated bot. Please check your parameters."
        );
        return;
      }

      // Sign atomic initialize_policy + WSOL wrap / SPL Approve if Live mode
      if (executionMode === "LIVE") {
        let sig: string | null = null;
        if (created.unsignedSetupTransaction) {
          try {
            sig = await signAndSendBase64Transaction(
              created.unsignedSetupTransaction
            );
          } catch {
            sig = null;
          }
        }

        if (sig) {
          await fetch(`/api/bots/${encodeURIComponent(created.bot.id)}`, {
            method: "PATCH",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ setupSignature: sig, status: "ACTIVE" }),
          });
          toast.success(
            "Encrypted strategy saved and onchain Policy PDA initialized."
          );
        } else {
          // Clean up unconfirmed bot immediately so canceled/failed deploys never leave ghost bots
          await fetch(`/api/bots/${encodeURIComponent(created.bot.id)}`, {
            method: "DELETE",
          }).catch(() => {});
          toast.error(
            "Deployment canceled — onchain Policy PDA transaction was not signed."
          );
        }
      } else {
        toast.success(
          "Encrypted strategy saved. Worker is ready to evaluate scheduled bars."
        );
      }

      await fetchBots();
    } catch {
      toast.error("Could not reach the bot service. Please try again.");
    } finally {
      setDeploying(false);
    }
  };

  const handleTogglePause = async (bot: PublicLiveBotRecord) => {
    setBusyBotId(bot.id);
    playTabTick();
    try {
      const authed = await ensureAuthenticatedSession();
      if (!authed) {
        toast.error("Sign the wallet ownership challenge to manage your bot.");
        return;
      }
      const nextStatus = bot.status === "ACTIVE" ? "PAUSED" : "ACTIVE";
      const res = await fetch(`/api/bots/${encodeURIComponent(bot.id)}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      if (!res.ok) {
        toast.error("Unable to update bot state.");
        return;
      }
      await fetchBots();
    } finally {
      setBusyBotId(null);
    }
  };

  const handleRevokeBot = async (bot: PublicLiveBotRecord) => {
    setBusyBotId(bot.id);
    playTabTick();
    try {
      const authed = await ensureAuthenticatedSession();
      if (!authed) {
        toast.error("Sign the wallet ownership challenge to revoke your bot.");
        return;
      }
      let revokeSig: string | undefined;

      if (bot.setupSignature) {
        const txRes = await fetch(`/api/bots/${encodeURIComponent(bot.id)}`, {
          method: "PATCH",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ buildRevokeTx: true }),
        });
        if (txRes.ok) {
          const txJson = (await txRes.json()) as { unsignedRevokeTransaction?: string };
          if (txJson.unsignedRevokeTransaction) {
            try {
              revokeSig =
                (await signAndSendBase64Transaction(txJson.unsignedRevokeTransaction)) ??
                undefined;
            } catch {
              // Still mark revoked locally even if wallet prompt is canceled
            }
          }
        }
      }

      await fetch(`/api/bots/${encodeURIComponent(bot.id)}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ status: "REVOKED", revokeSignature: revokeSig }),
      });
      toast.success("Bot policy revoked and execution halted.");
      await fetchBots();
    } finally {
      setBusyBotId(null);
    }
  };

  const handleDeleteBot = async (bot: PublicLiveBotRecord) => {
    setBusyBotId(bot.id);
    playTabTick();
    try {
      const authed = await ensureAuthenticatedSession();
      if (!authed) {
        toast.error("Sign the wallet ownership challenge to delete your bot.");
        return;
      }

      // Permanent Delete enforces onchain Revoke first for any live non-revoked Policy PDA
      if (bot.status !== "REVOKED" && bot.setupSignature) {
        const txRes = await fetch(`/api/bots/${encodeURIComponent(bot.id)}`, {
          method: "PATCH",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ buildRevokeTx: true }),
        });
        const txData = (await txRes.json()) as {
          unsignedRevokeTransaction?: string | null;
        };
        if (txData.unsignedRevokeTransaction) {
          const revokeSig = await signAndSendBase64Transaction(
            txData.unsignedRevokeTransaction
          );
          if (!revokeSig) {
            toast.error(
              "Onchain revoke signature is required before deleting an active bot."
            );
            return;
          }
          await fetch(`/api/bots/${encodeURIComponent(bot.id)}`, {
            method: "PATCH",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
              status: "REVOKED",
              revokeSignature: revokeSig,
            }),
          });
        }
      }

      const delRes = await fetch(`/api/bots/${encodeURIComponent(bot.id)}`, {
        method: "DELETE",
      });
      if (!delRes.ok) {
        toast.error("Unable to delete bot right now.");
        return;
      }
      toast.success("Bot revoked and permanently deleted.");
      await fetchBots();
    } catch {
      toast.error("Unable to delete bot right now.");
    } finally {
      setBusyBotId(null);
    }
  };

  const handleRunTickNow = async (bot: PublicLiveBotRecord) => {
    setBusyBotId(bot.id);
    playTabTick();
    try {
      const authed = await ensureAuthenticatedSession();
      if (!authed) {
        toast.error("Sign the wallet ownership challenge to run a manual bot tick.");
        return;
      }
      const res = await fetch(`/api/bots/${encodeURIComponent(bot.id)}/tick`, {
        method: "POST",
      });
      const data = (await res.json()) as {
        execution?: { status: string; reason: string; signature?: string | null };
        error?: string;
      };
      if (!res.ok) {
        toast.error(data.error ?? "Unable to run bot evaluation tick.");
        return;
      }
      const tickMsg = data.execution?.reason ?? "Bot evaluation tick completed.";
      if (data.execution?.status === "BLOCKED" || data.execution?.status === "FAILED") {
        toast.error(tickMsg);
      } else {
        toast.success(tickMsg);
      }
      await fetchBots();
    } catch {
      toast.error("Unable to run bot evaluation tick right now.");
    } finally {
      setBusyBotId(null);
    }
  };

  const pageSize = 10;
  const safePage = Math.min(botsPage, Math.max(1, Math.ceil(bots.length / pageSize)));
  const pagedBots = bots.slice((safePage - 1) * pageSize, safePage * pageSize);

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-line bg-surface p-4">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-line pb-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Bot className="size-4 text-accent" aria-hidden="true" />
              <h2 className="text-sm font-semibold text-fg">
                Automated Trading &amp; Onchain Risk Firewall
              </h2>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                  preflightUnlocked
                    ? "bg-success-bg text-success"
                    : "bg-warn-bg text-warn"
                }`}
              >
                {preflightUnlocked ? "Preflight Passed" : "Preflight Recommended"}
              </span>
              {config ? (
                <span className="rounded-full border border-line bg-bg-soft px-2.5 py-0.5 text-[11px] text-muted">
                  {config.rpcClusterLabel}
                </span>
              ) : null}
            </div>
            <p className="mt-1 text-xs text-muted">
              Encrypts your Pine script at rest (AES-256-GCM) and binds non-custodial SOL or USDC
              spending caps, equity mint allowlists, and signed CoinGecko basis checks onchain.{" "}
              <span className="inline-flex items-center gap-1 align-middle">
                <InfoTooltip topicId="risk-firewall" />
                <LearnMoreTrigger topicId="risk-firewall" />
              </span>
            </p>
          </div>

          <button
            type="button"
            onClick={handleConnectWallet}
            className="inline-flex h-9 w-full items-center justify-center gap-2 rounded-control border border-line bg-bg-soft px-3 text-xs font-semibold text-fg transition hover:border-line-strong lg:w-auto"
          >
            {walletIcon && connectedWallet ? (
              <img src={walletIcon} alt="" className="size-4 rounded" />
            ) : (
              <Wallet className="size-3.5 text-accent" aria-hidden="true" />
            )}
            {connectedWallet
              ? `${connectedWallet.slice(0, 4)}…${connectedWallet.slice(-4)}`
              : "Connect Wallet"}
          </button>
        </div>

        {/* Funding Asset + Mode Row */}
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="space-y-4 rounded-control border border-line bg-bg-soft/60 p-4">
            {/* 1. Trade Direction (top of hierarchy — decides Funding vs Target asset) */}
            <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
              <span className="text-xs font-semibold text-fg">Trade Direction</span>
              <div className="grid w-full grid-cols-3 rounded-lg border border-line bg-surface p-0.5 text-xs lg:inline-flex lg:w-auto">
                {(
                  [
                    { id: "AUTO", label: "Both (Pine)" },
                    { id: "BUY", label: "Buy Only" },
                    { id: "SELL", label: "Sell Only" },
                  ] as const
                ).map((dir) => (
                  <button
                    key={dir.id}
                    type="button"
                    onClick={() => {
                      playTabTick();
                      setTradeDirection(dir.id);
                    }}
                    className={`rounded-md px-2.5 py-1 text-center font-semibold transition ${
                      tradeDirection === dir.id
                        ? "bg-accent text-accent-ink"
                        : "text-muted hover:text-fg"
                    }`}
                  >
                    {dir.label}
                  </button>
                ))}
              </div>
            </div>

            {/* 2. Funding / Target / Settlement Asset (driven by Trade Direction) */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-fg">{assetLeverLabel}</span>
              <div className="inline-flex rounded-lg border border-line bg-surface p-0.5 text-xs">
                {(["SOL", "USDC"] as const).map((asset) => (
                  <button
                    key={asset}
                    type="button"
                    onClick={() => {
                      playTabTick();
                      setFundingAsset(asset);
                    }}
                    className={`rounded-md px-3 py-1 font-semibold transition ${
                      fundingAsset === asset
                        ? "bg-accent text-accent-ink"
                        : "text-muted hover:text-fg"
                    }`}
                  >
                    {asset === "SOL" ? "SOL (WSOL)" : "USDC"}
                  </button>
                ))}
              </div>
            </div>

            {/* 3. Execution Mode */}
            <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
              <span className="text-xs font-semibold text-fg">Execution Mode</span>
              <div className="grid w-full grid-cols-2 rounded-lg border border-line bg-surface p-0.5 text-xs lg:inline-flex lg:w-auto">
                {(["LIVE", "PAPER"] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => {
                      playTabTick();
                      setExecutionMode(mode);
                    }}
                    className={`w-full rounded-md px-3 py-1.5 text-center font-semibold transition lg:w-auto lg:py-1 ${
                      executionMode === mode
                        ? "bg-accent text-accent-ink"
                        : "text-muted hover:text-fg"
                    }`}
                  >
                    {mode === "LIVE" ? "Live Onchain" : "Paper Shadow"}
                  </button>
                ))}
              </div>
            </div>

            {/* 4. Trade Frequency */}
            <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
              <span className="text-xs font-semibold text-fg">Trade Frequency</span>
              <div className="flex flex-wrap items-center gap-1.5">
                {freqUnit !== "candle" ? (
                  <input
                    type="number"
                    min={freqUnit === "secs" ? 15 : 1}
                    max={freqUnit === "hours" ? 24 : freqUnit === "mins" ? 1440 : 3600}
                    value={freqValue}
                    onChange={(e) => {
                      const n = Number(e.target.value);
                      if (Number.isFinite(n) && n >= 1) setFreqValue(Math.floor(n));
                    }}
                    aria-label="Execution frequency value"
                    className="h-7 w-16 rounded-md border border-line bg-surface px-2 text-center text-xs font-semibold tabular-nums text-fg focus:border-accent focus:outline-none"
                  />
                ) : null}
                <div className="inline-flex rounded-lg border border-line bg-surface p-0.5 text-xs">
                  {(
                    [
                      { id: "candle", label: "Candle" },
                      { id: "secs", label: "Secs" },
                      { id: "mins", label: "Mins" },
                      { id: "hours", label: "Hours" },
                    ] as const
                  ).map((u) => (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() => {
                        playTabTick();
                        setFreqUnit(u.id);
                        if (u.id === "secs" && freqValue < 15) setFreqValue(30);
                        if (u.id === "mins" && freqValue > 60) setFreqValue(5);
                        if (u.id === "hours" && freqValue > 24) setFreqValue(1);
                      }}
                      className={`rounded-md px-2 py-1 font-semibold transition ${
                        freqUnit === u.id
                          ? "bg-accent text-accent-ink"
                          : "text-muted hover:text-fg"
                      }`}
                    >
                      {u.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="space-y-3 pt-1">
              <div>
                <div className="mb-1.5 flex items-center justify-between gap-2 text-xs">
                  <label htmlFor="temper-order-usd" className="text-muted">
                    Per-Order Size
                  </label>
                  <div className="flex items-center gap-1">
                    <span className="text-[11px] text-muted">$</span>
                    <input
                      id="temper-order-usd"
                      type="number"
                      inputMode="decimal"
                      min={0.5}
                      max={10000}
                      step={0.5}
                      value={orderUsdDraft}
                      aria-invalid={Boolean(fieldErrors.orderErr)}
                      onChange={(e) => {
                        const raw = e.target.value;
                        setOrderUsdDraft(raw);
                        const n = Number(raw);
                        if (raw.trim() !== "" && Number.isFinite(n) && n >= 0.5 && n <= 10_000) {
                          const rounded = Math.round(n * 100) / 100;
                          setOrderUsd(rounded);
                        }
                      }}
                      onBlur={() => {
                        if (!fieldErrors.orderErr) {
                          setOrderUsdDraft(String(orderUsd));
                        }
                      }}
                      className={`h-7 w-24 rounded-md border bg-surface px-2 text-right text-xs font-semibold tabular-nums text-fg focus:outline-none ${
                        fieldErrors.orderErr
                          ? "border-danger focus:border-danger"
                          : "border-line focus:border-accent"
                      }`}
                    />
                  </div>
                </div>
                <RangeSlider
                  min={0.5}
                  max={250}
                  step={0.5}
                  value={Math.min(250, Math.max(0.5, orderUsd))}
                  onValueChange={(next) => {
                    setOrderUsd(next);
                    setOrderUsdDraft(String(next));
                    if (next > dailySpendCapUsd) {
                      const nextCap = Math.ceil(next);
                      setDailySpendCapUsd(nextCap);
                      setDailyCapDraft(String(nextCap));
                    }
                  }}
                />
                {fieldErrors.orderErr ? (
                  <p className="mt-1 text-[11px] text-danger">{fieldErrors.orderErr}</p>
                ) : null}
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between gap-2 text-xs">
                  <label htmlFor="temper-daily-cap" className="text-muted">
                    24h Daily Spend Cap
                  </label>
                  <div className="flex items-center gap-1">
                    <span className="text-[11px] text-muted">$</span>
                    <input
                      id="temper-daily-cap"
                      type="number"
                      inputMode="decimal"
                      min={0.5}
                      max={100000}
                      step={1}
                      value={dailyCapDraft}
                      aria-invalid={Boolean(fieldErrors.capErr)}
                      onChange={(e) => {
                        const raw = e.target.value;
                        setDailyCapDraft(raw);
                        const n = Number(raw);
                        if (raw.trim() !== "" && Number.isFinite(n) && n >= 0.5 && n <= 100_000) {
                          const rounded = Math.round(n * 100) / 100;
                          setDailySpendCapUsd(rounded);
                        }
                      }}
                      onBlur={() => {
                        if (!fieldErrors.capErr) {
                          setDailyCapDraft(String(dailySpendCapUsd));
                        }
                      }}
                      className={`h-7 w-24 rounded-md border bg-surface px-2 text-right text-xs font-semibold tabular-nums text-fg focus:outline-none ${
                        fieldErrors.capErr
                          ? "border-danger focus:border-danger"
                          : "border-line focus:border-accent"
                      }`}
                    />
                  </div>
                </div>
                <RangeSlider
                  min={1}
                  max={1000}
                  step={1}
                  value={Math.min(1000, Math.max(1, dailySpendCapUsd))}
                  onValueChange={(next) => {
                    setDailySpendCapUsd(next);
                    setDailyCapDraft(String(next));
                    if (orderUsd > next) {
                      const nextOrder = Math.max(0.5, Math.floor(next * 2) / 2);
                      setOrderUsd(nextOrder);
                      setOrderUsdDraft(String(nextOrder));
                    }
                  }}
                />
                {fieldErrors.capErr ? (
                  <p className="mt-1 text-[11px] text-danger">{fieldErrors.capErr}</p>
                ) : null}
              </div>
            </div>
          </div>

          <div className="space-y-4 rounded-control border border-line bg-bg-soft/60 p-4">
            <div className="space-y-3">
              <div>
                <div className="mb-1.5 flex items-center justify-between gap-2 text-xs">
                  <span className="inline-flex items-center gap-1.5">
                    <label htmlFor="temper-basis-bps" className="text-muted">
                      Onchain Basis Spread Cap
                    </label>
                    <InfoTooltip topicId="basis-spread" />
                    <LearnMoreTrigger topicId="basis-spread" />
                  </span>
                  <div className="flex items-center gap-1">
                    <span className="text-[11px] text-muted">±</span>
                    <input
                      id="temper-basis-bps"
                      type="number"
                      inputMode="numeric"
                      min={10}
                      max={500}
                      step={5}
                      value={maxBasisDraft}
                      aria-invalid={Boolean(fieldErrors.basisErr)}
                      onChange={(e) => {
                        const raw = e.target.value;
                        setMaxBasisDraft(raw);
                        const n = Number(raw);
                        if (
                          raw.trim() !== "" &&
                          Number.isFinite(n) &&
                          Number.isInteger(n) &&
                          n >= 10 &&
                          n <= 500
                        ) {
                          setMaxBasisBps(n);
                        }
                      }}
                      onBlur={() => {
                        if (!fieldErrors.basisErr) {
                          setMaxBasisDraft(String(maxBasisBps));
                        }
                      }}
                      className={`h-7 w-20 rounded-md border bg-surface px-2 text-right text-xs font-semibold tabular-nums text-fg focus:outline-none ${
                        fieldErrors.basisErr
                          ? "border-danger focus:border-danger"
                          : "border-line focus:border-accent"
                      }`}
                    />
                    <span className="text-[11px] text-muted">bps</span>
                  </div>
                </div>
                <RangeSlider
                  min={25}
                  max={250}
                  step={5}
                  value={Math.min(250, Math.max(25, maxBasisBps))}
                  onValueChange={(next) => {
                    setMaxBasisBps(next);
                    setMaxBasisDraft(String(next));
                  }}
                  tone="warn"
                />
                {fieldErrors.basisErr ? (
                  <p className="mt-1 text-[11px] text-danger">{fieldErrors.basisErr}</p>
                ) : null}
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between gap-2 text-xs">
                  <label htmlFor="temper-drawdown-pct" className="text-muted">
                    Max Drawdown Kill Switch
                  </label>
                  <div className="flex items-center gap-1">
                    <input
                      id="temper-drawdown-pct"
                      type="number"
                      inputMode="decimal"
                      min={1}
                      max={50}
                      step={0.5}
                      value={maxDrawdownDraft}
                      aria-invalid={Boolean(fieldErrors.drawdownErr)}
                      onChange={(e) => {
                        const raw = e.target.value;
                        setMaxDrawdownDraft(raw);
                        const n = Number(raw);
                        if (raw.trim() !== "" && Number.isFinite(n) && n >= 1 && n <= 50) {
                          const rounded = Math.round(n * 100) / 100;
                          setMaxDrawdownPct(rounded);
                        }
                      }}
                      onBlur={() => {
                        if (!fieldErrors.drawdownErr) {
                          setMaxDrawdownDraft(String(maxDrawdownPct));
                        }
                      }}
                      className={`h-7 w-20 rounded-md border bg-surface px-2 text-right text-xs font-semibold tabular-nums text-fg focus:outline-none ${
                        fieldErrors.drawdownErr
                          ? "border-danger focus:border-danger"
                          : "border-line focus:border-accent"
                      }`}
                    />
                    <span className="text-[11px] text-muted">%</span>
                  </div>
                </div>
                <RangeSlider
                  min={2}
                  max={25}
                  step={1}
                  value={Math.min(25, Math.max(2, maxDrawdownPct))}
                  onValueChange={(next) => {
                    setMaxDrawdownPct(next);
                    setMaxDrawdownDraft(String(next));
                  }}
                  tone="danger"
                />
                {fieldErrors.drawdownErr ? (
                  <p className="mt-1 text-[11px] text-danger">{fieldErrors.drawdownErr}</p>
                ) : null}
              </div>
            </div>

            <div className="rounded-lg border border-line bg-surface p-3 text-[11px] text-muted">
              <div className="flex items-center gap-1.5 font-semibold text-fg">
                <Lock className="size-3.5 text-success" />
                <span>Non-Custodial &amp; Encrypted at Rest</span>
              </div>
              <p className="mt-1 leading-relaxed">
                Funds remain in your wallet ATA with a bounded SPL allowance. Your Pine script is
                encrypted with AES-256-GCM at rest and decrypted only in worker memory on bar close.
              </p>
              {config ? (
                <div className="mt-2 flex flex-wrap items-center gap-3 border-t border-line pt-2">
                  <span className="inline-flex items-center gap-1">
                    Program:
                    <a
                      href={`https://solscan.io/account/${config.programId}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-medium text-accent transition-colors hover:underline"
                      title={`View ${config.programId} on Solscan`}
                    >
                      <span>{`${config.programId.slice(0, 4)}...${config.programId.slice(-4)}`}</span>
                      <ExternalLink className="size-3 shrink-0" aria-hidden="true" />
                    </a>
                  </span>
                  <span className="inline-flex items-center gap-1">
                    Pair: <strong className="text-fg">{tradeDirection === "SELL" ? `${ticker} → ${fundingAsset}` : tradeDirection === "BUY" ? `${fundingAsset} → ${ticker}` : `${fundingAsset} ⇄ ${ticker}`}</strong>
                  </span>
                </div>
              ) : null}
            </div>
          </div>
        </div>



        {orderUsd > dailySpendCapUsd ? (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-danger/40 bg-danger-bg/80 px-3 py-2 text-[11px] text-danger">
            <div className="flex items-start gap-2">
              <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
              <span>
                Per-Order Size (${orderUsd.toFixed(2)}) exceeds your 24h Daily Spend Cap ($
                {dailySpendCapUsd.toFixed(2)}) — every swap would be blocked onchain.
              </span>
            </div>
            <button
              type="button"
              onClick={() => setOrderUsd(Math.max(0.5, Math.floor(dailySpendCapUsd * 2) / 2))}
              className="whitespace-nowrap rounded-md border border-danger/40 bg-surface px-2 py-0.5 text-[11px] font-semibold text-danger transition hover:bg-danger-bg"
            >
              Match ${dailySpendCapUsd.toFixed(2)} cap
            </button>
          </div>
        ) : null}

        {leverConflicts.length > 0 ? (
          <div className="mt-3 space-y-1.5 rounded-lg border border-warn/35 bg-warn-bg/60 px-3 py-2 text-[11px] text-warn">
            {leverConflicts.map((c, idx) => (
              <div key={idx} className="flex items-start gap-2">
                <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
                <span>{c.message}</span>
              </div>
            ))}
          </div>
        ) : null}

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-muted">
            Equity: <strong className="text-fg">{ticker}</strong> · Side:{" "}
            <strong className="text-fg">
              {tradeDirection === "AUTO" ? "Both (Pine)" : tradeDirection === "BUY" ? "Buy Only" : "Sell Only"}
            </strong>{" "}
            · Schedule:{" "}
            <strong className="text-fg">
              {formatFrequencyLabel(computedFrequencySec, timeframe)}
            </strong>
          </div>

          <div className="flex w-full flex-wrap items-center justify-end gap-2 lg:w-auto">
            <button
              type="button"
              disabled={simulating || deploying || fieldErrors.hasAny || orderUsd > dailySpendCapUsd}
              onClick={() => void handleSimulateCycle()}
              className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-control border border-accent/40 bg-accent/10 px-3.5 text-xs font-semibold text-accent transition hover:bg-accent/20 disabled:opacity-50 lg:flex-none"
            >
              <Sparkles className="size-3.5 shrink-0" />
              {simulating ? "Simulating…" : "Simulate 1 Cycle"}
            </button>

            {deploying ? (
              <div className="inline-flex h-9 flex-1 items-center justify-center rounded-control border border-line bg-bg-soft px-3 lg:flex-none">
                <AgentProgress label="Encrypting and initializing policy" compact />
              </div>
            ) : (
              <button
                type="button"
                disabled={(!isSimpleMode && lintBlocked) || deploying || fieldErrors.hasAny || orderUsd > dailySpendCapUsd}
                onClick={handleDeployBot}
                className="inline-flex h-9 flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-control bg-accent px-4 text-xs font-semibold text-accent-ink transition hover:bg-accent-hover disabled:opacity-50 lg:flex-none"
              >
                <ShieldCheck className="size-4 shrink-0" />
                {executionMode === "LIVE"
                  ? "Sign Policy & Deploy Live Bot"
                  : "Deploy Paper Bot"}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* 1-Cycle Dry-Run Simulation Canvas */}
      {simulating && !simulationResult ? (
        <div className="rounded-xl border border-line bg-surface p-5">
          <AgentProgress label="Fetching live wallet balances and Jupiter V1 dry quotes" compact />
        </div>
      ) : simulationResult ? (
        <CycleSimulationCanvas
          simulation={simulationResult}
          loading={simulating}
          onRefresh={() => void handleSimulateCycle()}
          onClose={() => setSimulationResult(null)}
        />
      ) : null}

      {/* Active Automated Bots & Execution Receipts */}
      <div className="rounded-xl border border-line bg-surface p-4">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-xs font-medium text-muted">
            Deployed bots &amp; live executions ({bots.length})
          </h3>
        </div>

        {loadingBots ? (
          <div className="py-4">
            <AgentProgress label="Loading deployed bots" compact />
          </div>
        ) : !sessionAuthenticated && bots.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-3 rounded-control border border-line bg-bg-soft p-5 text-center">
            <p className="max-w-md text-xs text-muted">
              {connectedWallet
                ? "Sign a free verification message to load your private bots for this wallet. Any active bots continue running safely on the server."
                : "Connect and verify your wallet to view your deployed bots and live executions."}
            </p>
            <button
              type="button"
              onClick={() => void handleVerifySession()}
              disabled={verifyingSession}
              className="inline-flex h-8 items-center justify-center rounded-control bg-accent px-3.5 text-xs font-semibold text-accent-ink transition hover:bg-accent-hover disabled:opacity-50"
            >
              {verifyingSession
                ? "Verifying..."
                : connectedWallet
                ? "Verify Wallet & Load Bots"
                : "Connect Wallet"}
            </button>
          </div>
        ) : bots.length === 0 ? (
          <div className="rounded-control border border-line bg-bg-soft p-5 text-center text-xs text-muted">
            No automated bots deployed yet. Configure your funding asset and risk levers above to launch your first strategy.
          </div>
        ) : (
          <div className="space-y-3">
            <div className="overflow-x-auto overflow-y-visible rounded-control border border-line">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-line bg-bg-soft text-[11px] uppercase text-muted">
                  <tr>
                    <th className="px-3.5 py-2.5">Bot &amp; Pair</th>
                    <th className="whitespace-nowrap px-3.5 py-2.5">24h Spend</th>
                    <th className="whitespace-nowrap px-3.5 py-2.5">Status</th>
                    <th className="whitespace-nowrap px-3.5 py-2.5">Latest Activity</th>
                    <th className="whitespace-nowrap px-3.5 py-2.5 text-right">Controls</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {pagedBots.map((bot) => {
                    const latest = bot.executions[0] ?? null;
                    const isBusy = busyBotId === bot.id;
                    const isExpanded = Boolean(expandedBotIds[bot.id]);
                    const toggleBotRow = () =>
                      setExpandedBotIds((prev) => ({ ...prev, [bot.id]: !prev[bot.id] }));
                    const pairLabel =
                      bot.tradeDirection === "SELL"
                        ? `${bot.ticker} → ${bot.fundingAsset}`
                        : bot.tradeDirection === "BUY"
                        ? `${bot.fundingAsset} → ${bot.ticker}`
                        : `${bot.fundingAsset} ⇄ ${bot.ticker}`;
                    const directionLabel =
                      bot.tradeDirection === "SELL"
                        ? "Sell Only"
                        : bot.tradeDirection === "BUY"
                        ? "Buy Only"
                        : "Both (Pine)";
                    return (
                      <Fragment key={bot.id}>
                        <tr
                          onClick={toggleBotRow}
                          aria-expanded={isExpanded}
                          className="cursor-pointer transition-colors hover:bg-surface-2/50"
                        >
                          <td className="px-3.5 py-3">
                            <div className="flex items-center gap-1.5">
                              <Link
                                href={`/app/terminal/${encodeURIComponent(bot.policyPda)}`}
                                onClick={(e) => e.stopPropagation()}
                                className="inline-flex items-center gap-1.5 font-semibold text-fg transition-colors hover:text-accent"
                              >
                                <span>{bot.name}</span>
                                <ExternalLink className="size-3 shrink-0 text-muted" />
                              </Link>
                            </div>
                            <div className="mt-0.5 text-[11px] tabular-nums text-muted">
                              {pairLabel} · ${bot.orderUsd.toFixed(2)}/fill
                            </div>
                          </td>
                          <td className="whitespace-nowrap px-3.5 py-3 tabular-nums">
                            <span className="font-medium text-fg">
                              ${bot.dailySpentUsd.toFixed(2)}
                            </span>
                            <span className="text-muted">
                              {" "}
                              / ${bot.dailySpendCapUsd.toFixed(2)}
                            </span>
                          </td>
                          <td className="whitespace-nowrap px-3.5 py-3">
                            <span
                              className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                                bot.status === "ACTIVE"
                                  ? "bg-success-bg text-success"
                                  : bot.status === "PAUSED"
                                  ? "bg-warn-bg text-warn"
                                  : "bg-danger-bg text-danger"
                              }`}
                            >
                              {bot.status === "ACTIVE"
                                ? bot.executionMode === "LIVE"
                                  ? "Active"
                                  : "Paper"
                                : bot.status === "PAUSED"
                                ? "Paused"
                                : "Revoked"}
                            </span>
                          </td>
                          <td className="whitespace-nowrap px-3.5 py-3">
                            {latest ? (
                              <div className="flex items-center gap-1.5 text-fg">
                                <span
                                  className={
                                    latest.status === "EXECUTED" || latest.status === "SIMULATED"
                                      ? "font-medium text-success"
                                      : latest.status === "BLOCKED"
                                      ? "font-medium text-warn"
                                      : latest.status === "FAILED"
                                      ? "font-medium text-danger"
                                      : "text-muted"
                                  }
                                >
                                  {latest.status === "EXECUTED"
                                    ? "Executed"
                                    : latest.status === "SIMULATED"
                                    ? "Simulated"
                                    : latest.status === "BLOCKED"
                                    ? "Blocked"
                                    : latest.status === "FAILED"
                                    ? "Failed"
                                    : "Skipped"}
                                </span>
                                <span className="text-muted">·</span>
                                <span className="text-[11px] text-muted">
                                  {formatHumanDateTime(latest.executedAt)}
                                </span>
                              </div>
                            ) : (
                              <span className="text-[11px] text-muted">Awaiting next bar</span>
                            )}
                          </td>
                          <td className="whitespace-nowrap px-3.5 py-3 text-right">
                            <div className="inline-flex items-center justify-end gap-1.5">
                              <OverflowActions
                                size="sm"
                                expandDirection="auto"
                                collapseOnAction
                                openLabel="More bot actions"
                                closeLabel="Close bot actions"
                                primaryActions={[
                                  ...(bot.status === "ACTIVE"
                                    ? [
                                        {
                                          id: "run-tick",
                                          label: "Run Tick",
                                          icon: <Zap className="size-3" />,
                                          disabled: isBusy,
                                          onClick: () => void handleRunTickNow(bot),
                                          className:
                                            "border-accent/40 bg-accent/10 font-semibold text-accent hover:bg-accent/20",
                                        } satisfies OverflowActionItem,
                                      ]
                                    : []),
                                  ...(bot.status !== "REVOKED"
                                    ? [
                                        {
                                          id: "toggle-pause",
                                          label: bot.status === "ACTIVE" ? "Pause" : "Resume",
                                          icon:
                                            bot.status === "ACTIVE" ? (
                                              <Pause className="size-3" />
                                            ) : (
                                              <Play className="size-3" />
                                            ),
                                          disabled: isBusy,
                                          onClick: () => void handleTogglePause(bot),
                                        } satisfies OverflowActionItem,
                                      ]
                                    : []),
                                ]}
                                overflowActions={[
                                  ...(bot.status !== "REVOKED"
                                    ? [
                                        {
                                          id: "revoke",
                                          label: "Revoke",
                                          icon: <ShieldOff className="size-3" />,
                                          disabled: isBusy,
                                          onClick: () => void handleRevokeBot(bot),
                                          className:
                                            "border-warn/40 bg-warn-bg font-semibold text-warn hover:opacity-90",
                                        } satisfies OverflowActionItem,
                                      ]
                                    : []),
                                  {
                                    id: "delete",
                                    label: "Delete",
                                    icon: <Trash2 className="size-3" />,
                                    disabled: isBusy,
                                    onClick: () => void handleDeleteBot(bot),
                                    className:
                                      "border-danger/40 bg-danger-bg font-semibold text-danger hover:opacity-90",
                                  },
                                ]}
                              />
                              <span
                                aria-hidden="true"
                                className="ml-0.5 inline-flex size-6 shrink-0 items-center justify-center rounded-md text-muted transition-colors hover:text-fg"
                              >
                                <ChevronDown
                                  className={`size-4 transition-transform duration-200 ${
                                    isExpanded ? "rotate-180 text-fg" : ""
                                  }`}
                                />
                              </span>
                            </div>
                          </td>
                        </tr>
                        {isExpanded ? (
                          <tr className="bg-surface-2/35">
                            <td colSpan={5} className="px-4 py-3">
                              <div className="grid gap-3 text-xs sm:grid-cols-2 lg:grid-cols-4">
                                <div className="space-y-1">
                                  <div className="text-[11px] font-medium text-muted">
                                    Policy PDA
                                  </div>
                                  <div
                                    className="flex flex-wrap items-center gap-2"
                                    onClick={(e) => e.stopPropagation()}
                                  >
                                    <CopyableHash
                                      value={bot.policyPda}
                                      head={6}
                                      tail={6}
                                      label="Copy Policy PDA"
                                    />
                                    <Link
                                      href={`/app/terminal/${encodeURIComponent(bot.policyPda)}`}
                                      className="inline-flex items-center gap-1 text-[11px] font-medium text-accent hover:underline"
                                    >
                                      Dashboard
                                      <ExternalLink className="size-3" />
                                    </Link>
                                  </div>
                                </div>

                                <div className="space-y-1">
                                  <div className="text-[11px] font-medium text-muted">
                                    Schedule &amp; Mode
                                  </div>
                                  <div className="font-medium text-fg">
                                    {formatFrequencyLabel(bot.frequencySec, bot.timeframe)} ·{" "}
                                    {bot.executionMode === "LIVE" ? "Live Onchain" : "Paper Shadow"}
                                  </div>
                                  <div className="text-[11px] text-muted">{directionLabel}</div>
                                </div>

                                <div className="space-y-1">
                                  <div className="text-[11px] font-medium text-muted">
                                    Guardrails &amp; Security
                                  </div>
                                  <div className="font-medium tabular-nums text-fg">
                                    ±{bot.maxBasisBps} bps basis cap
                                  </div>
                                  <div className="text-[11px] text-success">
                                    AES-256-GCM encrypted
                                  </div>
                                </div>

                                <div className="space-y-1">
                                  <div className="text-[11px] font-medium text-muted">
                                    Latest Execution Detail
                                  </div>
                                  {latest ? (
                                    latest.explorerUrl && latest.signature ? (
                                      <a
                                        href={latest.explorerUrl}
                                        target="_blank"
                                        rel="noreferrer"
                                        onClick={(e) => e.stopPropagation()}
                                        className="inline-flex items-center gap-1 font-medium text-accent hover:underline"
                                      >
                                        <span>
                                          {latest.signature.slice(0, 6)}…{latest.signature.slice(-6)}
                                        </span>
                                        <ExternalLink className="size-3" />
                                      </a>
                                    ) : (
                                      <div
                                        className={`border-l-2 pl-2.5 text-xs leading-relaxed text-fg whitespace-normal break-words ${
                                          (latest.status === "BLOCKED" || latest.status === "FAILED")
                                            ? "border-danger/60"
                                            : "border-accent/60"
                                        }`}
                                      >
                                        {latest.reason}
                                      </div>
                                    )
                                  ) : (
                                    <div className="text-[11px] text-muted">
                                      No executions recorded yet.
                                    </div>
                                  )}
                                </div>
                              </div>
                            </td>
                          </tr>
                        ) : null}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <MotionPagination
              page={safePage}
              totalItems={bots.length}
              pageSize={pageSize}
              onPageChange={setBotsPage}
            />
          </div>
        )}
      </div>
    </div>
  );
}
