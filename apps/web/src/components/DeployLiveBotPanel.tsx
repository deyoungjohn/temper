"use client";

import { useCallback, useEffect, useState } from "react";
import type { GateEvaluationResult, OhlcvTimeframe, PublicLiveBotRecord } from "@temper/core";
import {
  Bot,
  ExternalLink,
  Lock,
  Pause,
  Play,
  ShieldCheck,
  ShieldOff,
  Wallet,
  Zap,
} from "lucide-react";
import { RangeSlider } from "@/components/motion/range-slider";
import { MotionPagination } from "@/components/motion/pagination";
import { AgentProgress } from "@/components/motion/agent-progress";
import { CopyableHash } from "@/components/ui/copyable-hash";
import { formatHumanDateTime } from "@/lib/ui-labels";
import { playTabTick } from "@/lib/sound";

const BASE58_ALPHABET = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";

function bytesToBase58(bytes: Uint8Array): string {
  const digits = [0];
  for (let i = 0; i < bytes.length; i++) {
    let carry = bytes[i]!;
    for (let j = 0; j < digits.length; j++) {
      carry += digits[j]! << 8;
      digits[j] = carry % 58;
      carry = (carry / 58) | 0;
    }
    while (carry > 0) {
      digits.push(carry % 58);
      carry = (carry / 58) | 0;
    }
  }
  let leadingZeros = "";
  for (let i = 0; i < bytes.length && bytes[i] === 0; i++) {
    leadingZeros += "1";
  }
  return leadingZeros + digits.reverse().map((d) => BASE58_ALPHABET[d]).join("");
}

function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

interface SolanaInjectedProvider {
  publicKey?: { toBase58(): string };
  connect: () => Promise<{ publicKey: { toBase58(): string } }>;
  request?: (args: {
    method: string;
    params?: Record<string, unknown>;
  }) => Promise<{ signature?: string } | string>;
}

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
  const [botsPage, setBotsPage] = useState(1);

  const [walletAddress, setWalletAddress] = useState<string>("");
  const [fundingAsset, setFundingAsset] = useState<"SOL" | "USDC">("SOL");
  const [executionMode, setExecutionMode] = useState<"LIVE" | "PAPER">("LIVE");
  const [orderUsd, setOrderUsd] = useState<number>(10);
  const [dailySpendCapUsd, setDailySpendCapUsd] = useState<number>(50);
  const [maxBasisBps, setMaxBasisBps] = useState<number>(75);
  const [maxDrawdownPct, setMaxDrawdownPct] = useState<number>(10);

  const [deploying, setDeploying] = useState(false);
  const [busyBotId, setBusyBotId] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [errorNotice, setErrorNotice] = useState<string | null>(null);

  const preflightUnlocked = Boolean(gateEval?.passed && !scriptEditedSincePass);

  const fetchBots = useCallback(async () => {
    try {
      const res = await fetch("/api/bots");
      if (!res.ok) return;
      const data = (await res.json()) as {
        bots?: PublicLiveBotRecord[];
        config?: WorkerPublicConfig;
      };
      setBots(data.bots ?? []);
      if (data.config) setConfig(data.config);
    } catch {
      // Keep existing state on transient network hiccup
    } finally {
      setLoadingBots(false);
    }
  }, []);

  useEffect(() => {
    void fetchBots();
  }, [fetchBots]);

  const getWalletProvider = (): SolanaInjectedProvider | null => {
    if (typeof window === "undefined") return null;
    const win = window as unknown as {
      solana?: SolanaInjectedProvider;
      solflare?: SolanaInjectedProvider;
    };
    return win.solana ?? win.solflare ?? null;
  };

  const handleConnectWallet = async (): Promise<string | null> => {
    setErrorNotice(null);
    const provider = getWalletProvider();
    if (!provider || typeof provider.connect !== "function") {
      setErrorNotice(
        "No Solana browser wallet detected. Install Phantom or Solflare to sign onchain risk policies."
      );
      return null;
    }
    try {
      const res = await provider.connect();
      const pubkey = res.publicKey?.toBase58() ?? provider.publicKey?.toBase58() ?? "";
      if (!pubkey) {
        setErrorNotice("Wallet did not return a Solana public key. Please reconnect.");
        return null;
      }
      setWalletAddress(pubkey);
      return pubkey;
    } catch {
      setErrorNotice("Wallet connection was canceled.");
      return null;
    }
  };

  const handleDeployBot = async () => {
    if (deploying || lintBlocked) return;
    setErrorNotice(null);
    setStatusNotice(null);
    playTabTick();

    let owner = walletAddress.trim();
    if (!owner) {
      const connected = await handleConnectWallet();
      if (!connected) return;
      owner = connected;
    }

    setDeploying(true);
    try {
      const createRes = await fetch("/api/bots", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name: `${strategyName} (${ticker})`,
          ownerWallet: owner,
          poolAddress,
          timeframe,
          fundingAsset,
          orderUsd,
          maxOrderUsd: Math.max(orderUsd, Number((orderUsd * 1.5).toFixed(2))),
          dailySpendCapUsd: Math.max(orderUsd, dailySpendCapUsd),
          maxBasisBps,
          maxDrawdownPct,
          executionMode,
          source,
        }),
      });

      const created = (await createRes.json()) as {
        bot?: PublicLiveBotRecord;
        unsignedSetupTransaction?: string | null;
        error?: string;
      };

      if (!createRes.ok || !created.bot) {
        setErrorNotice(
          created.error ?? "Unable to deploy automated bot. Please check your parameters."
        );
        return;
      }

      // Sign atomic initialize_policy + WSOL wrap / SPL Approve if Live mode and wallet supports request
      const provider = getWalletProvider();
      if (
        executionMode === "LIVE" &&
        created.unsignedSetupTransaction &&
        provider?.request
      ) {
        try {
          const base58Message = bytesToBase58(
            base64ToBytes(created.unsignedSetupTransaction)
          );
          const signed = await provider.request({
            method: "signAndSendTransaction",
            params: { message: base58Message },
          });
          const sig =
            typeof signed === "string"
              ? signed
              : typeof signed?.signature === "string"
              ? signed.signature
              : null;
          if (sig) {
            await fetch(`/api/bots/${encodeURIComponent(created.bot.id)}`, {
              method: "PATCH",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({ setupSignature: sig }),
            });
            setStatusNotice(
              "Encrypted strategy saved and onchain Policy PDA initialized."
            );
          }
        } catch {
          setStatusNotice(
            "Encrypted strategy saved. Onchain policy signature was skipped and can be signed anytime."
          );
        }
      } else {
        setStatusNotice(
          "Encrypted strategy saved. Worker is ready to evaluate scheduled bars."
        );
      }

      await fetchBots();
    } catch {
      setErrorNotice("Could not reach the bot service. Please try again.");
    } finally {
      setDeploying(false);
    }
  };

  const handleTogglePause = async (bot: PublicLiveBotRecord) => {
    setBusyBotId(bot.id);
    setErrorNotice(null);
    playTabTick();
    try {
      const nextStatus = bot.status === "ACTIVE" ? "PAUSED" : "ACTIVE";
      const res = await fetch(`/api/bots/${encodeURIComponent(bot.id)}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      if (!res.ok) {
        setErrorNotice("Unable to update bot state.");
        return;
      }
      await fetchBots();
    } finally {
      setBusyBotId(null);
    }
  };

  const handleRevokeBot = async (bot: PublicLiveBotRecord) => {
    setBusyBotId(bot.id);
    setErrorNotice(null);
    playTabTick();
    try {
      let revokeSig: string | undefined;
      const provider = getWalletProvider();
      if (bot.setupSignature && provider?.request) {
        const txRes = await fetch(`/api/bots/${encodeURIComponent(bot.id)}`, {
          method: "PATCH",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ buildRevokeTx: true }),
        });
        if (txRes.ok) {
          const txJson = (await txRes.json()) as { unsignedRevokeTransaction?: string };
          if (txJson.unsignedRevokeTransaction) {
            try {
              const signed = await provider.request({
                method: "signAndSendTransaction",
                params: {
                  message: bytesToBase58(base64ToBytes(txJson.unsignedRevokeTransaction)),
                },
              });
              revokeSig =
                typeof signed === "string"
                  ? signed
                  : typeof signed?.signature === "string"
                  ? signed.signature
                  : undefined;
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
      setStatusNotice("Bot policy revoked and execution halted.");
      await fetchBots();
    } finally {
      setBusyBotId(null);
    }
  };

  const handleRunTickNow = async (bot: PublicLiveBotRecord) => {
    setBusyBotId(bot.id);
    setErrorNotice(null);
    setStatusNotice(null);
    playTabTick();
    try {
      const res = await fetch(`/api/bots/${encodeURIComponent(bot.id)}/tick`, {
        method: "POST",
      });
      const data = (await res.json()) as {
        execution?: { status: string; reason: string; signature?: string | null };
        error?: string;
      };
      if (!res.ok) {
        setErrorNotice(data.error ?? "Unable to run bot evaluation tick.");
        return;
      }
      setStatusNotice(data.execution?.reason ?? "Bot evaluation tick completed.");
      await fetchBots();
    } catch {
      setErrorNotice("Unable to run bot evaluation tick right now.");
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
              <Bot className="size-4 text-accent" />
              <h3 className="text-sm font-semibold text-fg">
                Automated Trading &amp; Onchain Risk Firewall
              </h3>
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
              spending caps, equity mint allowlists, and signed CoinGecko basis checks onchain.
            </p>
          </div>

          <button
            type="button"
            onClick={handleConnectWallet}
            className="inline-flex h-9 items-center gap-2 rounded-control border border-line bg-bg-soft px-3 text-xs font-semibold text-fg transition hover:border-line-strong"
          >
            <Wallet className="size-3.5 text-accent" />
            {walletAddress
              ? `${walletAddress.slice(0, 4)}…${walletAddress.slice(-4)}`
              : "Connect Wallet"}
          </button>
        </div>

        {/* Funding Asset + Mode Row */}
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="space-y-4 rounded-control border border-line bg-bg-soft/60 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-fg">Funding Asset</span>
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

            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-fg">Execution Mode</span>
              <div className="inline-flex rounded-lg border border-line bg-surface p-0.5 text-xs">
                {(["LIVE", "PAPER"] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => {
                      playTabTick();
                      setExecutionMode(mode);
                    }}
                    className={`rounded-md px-3 py-1 font-semibold transition ${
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

            <div className="space-y-3 pt-1">
              <div>
                <div className="mb-1.5 flex items-center justify-between text-xs">
                  <span className="text-muted">Per-Order Size</span>
                  <span className="font-semibold tabular-nums text-fg">
                    ${orderUsd.toFixed(2)}
                  </span>
                </div>
                <RangeSlider
                  min={5}
                  max={250}
                  step={5}
                  value={orderUsd}
                  onValueChange={setOrderUsd}
                  showTicks={false}
                />
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between text-xs">
                  <span className="text-muted">24h Daily Spend Cap</span>
                  <span className="font-semibold tabular-nums text-fg">
                    ${dailySpendCapUsd.toFixed(2)}
                  </span>
                </div>
                <RangeSlider
                  min={10}
                  max={1000}
                  step={10}
                  value={dailySpendCapUsd}
                  onValueChange={setDailySpendCapUsd}
                  showTicks={false}
                />
              </div>
            </div>
          </div>

          <div className="space-y-4 rounded-control border border-line bg-bg-soft/60 p-4">
            <div className="space-y-3">
              <div>
                <div className="mb-1.5 flex items-center justify-between text-xs">
                  <span className="text-muted">Onchain Basis Spread Cap</span>
                  <span className="font-semibold tabular-nums text-fg">
                    ±{maxBasisBps} bps
                  </span>
                </div>
                <RangeSlider
                  min={25}
                  max={250}
                  step={5}
                  value={maxBasisBps}
                  onValueChange={setMaxBasisBps}
                  tone="warn"
                  showTicks={false}
                />
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between text-xs">
                  <span className="text-muted">Max Drawdown Kill Switch</span>
                  <span className="font-semibold tabular-nums text-fg">
                    {maxDrawdownPct.toFixed(2)}%
                  </span>
                </div>
                <RangeSlider
                  min={2}
                  max={25}
                  step={1}
                  value={maxDrawdownPct}
                  onValueChange={setMaxDrawdownPct}
                  tone="danger"
                  showTicks={false}
                />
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
                    <CopyableHash
                      value={config.programId}
                      head={4}
                      tail={4}
                      label="Copy onchain firewall program ID"
                    />
                  </span>
                  <span className="inline-flex items-center gap-1">
                    Pair: <strong className="text-fg">{fundingAsset} / {ticker}</strong>
                  </span>
                </div>
              ) : null}
            </div>
          </div>
        </div>

        {errorNotice ? (
          <div className="mt-3 rounded-lg border border-danger/35 bg-danger-bg px-3.5 py-2.5 text-xs text-danger">
            {errorNotice}
          </div>
        ) : null}

        {statusNotice ? (
          <div className="mt-3 rounded-lg border border-success/35 bg-success-bg px-3.5 py-2.5 text-xs text-success">
            {statusNotice}
          </div>
        ) : null}

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-muted">
            Target: <strong className="text-fg">{ticker}</strong> · Interval:{" "}
            <strong className="text-fg">{timeframe}</strong> · Strategy:{" "}
            <strong className="text-fg">{strategyName}</strong>
          </div>

          {deploying ? (
            <div className="inline-flex h-9 items-center rounded-control border border-line bg-bg-soft px-3">
              <AgentProgress label="Encrypting and initializing policy" compact />
            </div>
          ) : (
            <button
              type="button"
              disabled={lintBlocked || deploying}
              onClick={handleDeployBot}
              className="inline-flex h-9 items-center gap-2 rounded-control bg-accent px-4 text-xs font-semibold text-accent-ink transition hover:bg-accent-hover disabled:opacity-50"
            >
              <ShieldCheck className="size-4" />
              {executionMode === "LIVE"
                ? "Sign Policy & Deploy Live Bot"
                : "Deploy Paper Bot"}
            </button>
          )}
        </div>
      </div>

      {/* Active Automated Bots & Execution Receipts */}
      <div className="rounded-xl border border-line bg-surface p-4">
        <div className="mb-3 flex items-center justify-between">
          <h4 className="text-xs font-semibold uppercase tracking-wide text-muted">
            Deployed Bots &amp; Live Executions ({bots.length})
          </h4>
        </div>

        {loadingBots ? (
          <div className="py-4">
            <AgentProgress label="Loading deployed bots" compact />
          </div>
        ) : bots.length === 0 ? (
          <div className="rounded-control border border-line bg-bg-soft p-5 text-center text-xs text-muted">
            No automated bots deployed yet. Configure your funding asset and risk levers above to launch your first {ticker} strategy.
          </div>
        ) : (
          <div className="space-y-3">
            <div className="overflow-x-auto rounded-control border border-line">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-line bg-bg-soft text-[11px] uppercase text-muted">
                  <tr>
                    <th className="px-3.5 py-2.5">Bot &amp; Policy PDA</th>
                    <th className="px-3.5 py-2.5">Funding &amp; Caps</th>
                    <th className="px-3.5 py-2.5">Status</th>
                    <th className="px-3.5 py-2.5">Latest Fill / Solscan</th>
                    <th className="px-3.5 py-2.5 text-right">Controls</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {pagedBots.map((bot) => {
                    const latest = bot.executions[0] ?? null;
                    const isBusy = busyBotId === bot.id;
                    return (
                      <tr key={bot.id} className="hover:bg-surface-2/50">
                        <td className="px-3.5 py-3">
                          <div className="font-semibold text-fg">{bot.name}</div>
                          <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-muted">
                            <CopyableHash
                              value={bot.policyPda}
                              head={4}
                              tail={4}
                              label="Copy Policy PDA"
                            />
                            <span>·</span>
                            <span>{bot.timeframe}</span>
                            <span>·</span>
                            <span className="text-success">AES-256-GCM</span>
                          </div>
                        </td>
                        <td className="px-3.5 py-3 tabular-nums">
                          <div className="font-medium text-fg">
                            {bot.fundingAsset} to {bot.ticker} · ${bot.orderUsd.toFixed(2)}/fill
                          </div>
                          <div className="mt-0.5 text-[11px] text-muted">
                            Spent ${bot.dailySpentUsd.toFixed(2)} / ${bot.dailySpendCapUsd.toFixed(2)} · ±{bot.maxBasisBps} bps
                          </div>
                        </td>
                        <td className="px-3.5 py-3">
                          <span
                            className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                              bot.status === "ACTIVE"
                                ? "bg-success-bg text-success"
                                : bot.status === "PAUSED"
                                ? "bg-warn-bg text-warn"
                                : "bg-danger-bg text-danger"
                            }`}
                          >
                            {bot.status === "ACTIVE"
                              ? `Active · ${bot.executionMode === "LIVE" ? "Live" : "Paper"}`
                              : bot.status === "PAUSED"
                              ? "Paused"
                              : "Revoked"}
                          </span>
                        </td>
                        <td className="px-3.5 py-3">
                          {latest ? (
                            <div className="space-y-0.5">
                              <div className="text-fg">
                                {latest.status === "EXECUTED"
                                  ? "Executed"
                                  : latest.status === "SIMULATED"
                                  ? "Simulated"
                                  : latest.status === "BLOCKED"
                                  ? "Blocked"
                                  : "Skipped"}{" "}
                                · {formatHumanDateTime(latest.executedAt)}
                              </div>
                              {latest.explorerUrl && latest.signature ? (
                                <a
                                  href={latest.explorerUrl}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex items-center gap-1 text-[11px] font-medium text-accent hover:underline"
                                >
                                  <span>
                                    {latest.signature.slice(0, 4)}…{latest.signature.slice(-4)}
                                  </span>
                                  <ExternalLink className="size-3" />
                                </a>
                              ) : (
                                <div className="max-w-[240px] truncate text-[11px] text-muted">
                                  {latest.reason}
                                </div>
                              )}
                            </div>
                          ) : (
                            <span className="text-[11px] text-muted">Awaiting next bar</span>
                          )}
                        </td>
                        <td className="px-3.5 py-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            {bot.status === "ACTIVE" ? (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleRunTickNow(bot)}
                                className="inline-flex h-7 items-center gap-1 rounded-md border border-accent/40 bg-accent/10 px-2.5 text-[11px] font-semibold text-accent transition hover:bg-accent/20 disabled:opacity-50"
                              >
                                <Zap className="size-3" />
                                Run Tick
                              </button>
                            ) : null}
                            {bot.status !== "REVOKED" ? (
                              <>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => handleTogglePause(bot)}
                                  className="inline-flex h-7 items-center gap-1 rounded-md border border-line bg-bg-soft px-2 text-[11px] font-medium text-fg transition hover:border-line-strong disabled:opacity-50"
                                >
                                  {bot.status === "ACTIVE" ? (
                                    <>
                                      <Pause className="size-3" />
                                      Pause
                                    </>
                                  ) : (
                                    <>
                                      <Play className="size-3" />
                                      Resume
                                    </>
                                  )}
                                </button>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => handleRevokeBot(bot)}
                                  className="inline-flex h-7 items-center gap-1 rounded-md border border-danger/35 bg-danger-bg px-2 text-[11px] font-semibold text-danger transition hover:opacity-90 disabled:opacity-50"
                                >
                                  <ShieldOff className="size-3" />
                                  Revoke
                                </button>
                              </>
                            ) : null}
                          </div>
                        </td>
                      </tr>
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
