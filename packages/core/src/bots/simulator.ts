import { Connection, PublicKey } from "@solana/web3.js";
import { MarketDataClient } from "../market-data/client.js";
import { findVerifiedPool } from "../market-data/registry.js";
import { runPineBacktestSandboxed } from "../pine/sandbox.js";
import {
  SPL_TOKEN_PROGRAM_ID,
  USDC_MINT_ADDRESS,
  WSOL_MINT_ADDRESS,
  deriveAssociatedTokenAddress,
} from "../solana/firewall-program.js";
import { fetchJupiterQuote } from "../solana/jupiter.js";
import { resolveEquityMintForTicker } from "./runner.js";
import type { BotTradeDirection, LiveBotRecord } from "./types.js";

export type SimulationNodeKind = "START" | "BUY" | "SELL" | "BLOCKED" | "SUMMARY";

export interface SimulationBalances {
  fundingSymbol: "SOL" | "USDC";
  fundingAmount: number;
  equitySymbol: string;
  equityAmount: number;
}

export interface CycleSimulationNode {
  step: number;
  kind: SimulationNodeKind;
  badge: string;
  timestampIso: string;
  offsetLabel: string;
  headline: string;
  detail: string;
  notionalUsd: number | null;
  assetDelta: string | null;
  balancesAfter: SimulationBalances;
  quoteLabel: string | null;
}

export interface CycleSimulationResult {
  ticker: string;
  fundingAsset: "SOL" | "USDC";
  tradeDirection: BotTradeDirection;
  scheduleLabel: string;
  walletBalanceSource: "live" | "reference";
  quoteSource: "jupiter-v1" | "spot-estimate";
  liveBasisBps: number;
  maxBasisBps: number;
  basisPassed: boolean;
  fundingUsdPrice: number;
  equityUsdPrice: number;
  buyPriceImpactBps: number | null;
  sellPriceImpactBps: number | null;
  startingBalances: SimulationBalances;
  endingBalances: SimulationBalances;
  totalFillsPlanned: number;
  totalFillsIn24hCap: number;
  totalSimulatedUsd: number;
  nodes: CycleSimulationNode[];
  disclaimer: string;
}

export interface SimulateCycleInput {
  poolAddress: string;
  timeframe: LiveBotRecord["timeframe"];
  fundingAsset: "SOL" | "USDC";
  tradeDirection: BotTradeDirection;
  frequencySec: number | null;
  orderUsd: number;
  dailySpendCapUsd: number;
  maxBasisBps: number;
  source: string;
  ownerWallet?: string | null;
  /** Optional offline override for deterministic unit tests. */
  skipNetworkQuotes?: boolean;
}

const TIMEFRAME_SEC: Record<LiveBotRecord["timeframe"], number> = {
  "5m": 300,
  "15m": 900,
  "1h": 3600,
  "1d": 86400,
};

function formatOffset(sec: number): string {
  if (sec <= 0) return "Now";
  if (sec >= 86400 && sec % 86400 === 0) return `+${sec / 86400}d`;
  if (sec >= 3600 && sec % 3600 === 0) return `+${sec / 3600}h`;
  if (sec >= 60 && sec % 60 === 0) return `+${sec / 60}m`;
  if (sec >= 3600) return `+${(sec / 3600).toFixed(1)}h`;
  if (sec >= 60) return `+${Math.round(sec / 60)}m`;
  return `+${sec}s`;
}

function formatScheduleLabel(frequencySec: number | null, timeframe: LiveBotRecord["timeframe"]): string {
  if (frequencySec && frequencySec > 0) {
    if (frequencySec >= 3600 && frequencySec % 3600 === 0) return `Every ${frequencySec / 3600}h`;
    if (frequencySec >= 60 && frequencySec % 60 === 0) return `Every ${frequencySec / 60}m`;
    return `Every ${frequencySec}s`;
  }
  return `${timeframe} candle`;
}

function fmtAsset(amount: number, symbol: string): string {
  const decimals = symbol === "USDC" ? 2 : symbol === "SOL" ? 4 : 5;
  return `${amount.toFixed(decimals)} ${symbol}`;
}

async function fetchLiveWalletBalances(
  ownerWallet: string,
  fundingAsset: "SOL" | "USDC",
  equityMintStr: string,
  equitySymbol: string
): Promise<SimulationBalances | null> {
  try {
    const rpcUrl = (process.env.SOLANA_RPC_URL ?? "https://api.mainnet-beta.solana.com").trim();
    const connection = new Connection(rpcUrl, "confirmed");
    const ownerPk = new PublicKey(ownerWallet);
    const equityMintPk = new PublicKey(equityMintStr);

    const [nativeLamports, wsolBal, usdcBal, equityMintInfo] = await Promise.all([
      connection.getBalance(ownerPk, "confirmed").catch(() => 0),
      connection
        .getTokenAccountBalance(
          deriveAssociatedTokenAddress(ownerPk, new PublicKey(WSOL_MINT_ADDRESS), SPL_TOKEN_PROGRAM_ID),
          "confirmed"
        )
        .catch(() => null),
      connection
        .getTokenAccountBalance(
          deriveAssociatedTokenAddress(ownerPk, new PublicKey(USDC_MINT_ADDRESS), SPL_TOKEN_PROGRAM_ID),
          "confirmed"
        )
        .catch(() => null),
      connection.getAccountInfo(equityMintPk, "confirmed").catch(() => null),
    ]);

    const equityProgramId = equityMintInfo?.owner ?? SPL_TOKEN_PROGRAM_ID;
    const equityAta = deriveAssociatedTokenAddress(ownerPk, equityMintPk, equityProgramId);
    const equityBal = await connection.getTokenAccountBalance(equityAta, "confirmed").catch(() => null);

    const wsolUi = Number(wsolBal?.value?.uiAmountString ?? wsolBal?.value?.uiAmount ?? 0);
    const nativeSolUi = nativeLamports / 1_000_000_000;
    const usdcUi = Number(usdcBal?.value?.uiAmountString ?? usdcBal?.value?.uiAmount ?? 0);
    const equityUi = Number(equityBal?.value?.uiAmountString ?? equityBal?.value?.uiAmount ?? 0);

    // Reserve 0.005 SOL for tx fees when computing spendable SOL/WSOL
    const spendableSol = Math.max(0, wsolUi + Math.max(0, nativeSolUi - 0.005));

    return {
      fundingSymbol: fundingAsset,
      fundingAmount: fundingAsset === "SOL" ? spendableSol : usdcUi,
      equitySymbol,
      equityAmount: equityUi,
    };
  } catch {
    return null;
  }
}

export async function simulateOneCycle(input: SimulateCycleInput): Promise<CycleSimulationResult> {
  const pool = findVerifiedPool(input.poolAddress);
  if (!pool) {
    throw new Error("Verified tokenized equity pool not found.");
  }

  const equityMint = resolveEquityMintForTicker(pool.ticker);
  if (!equityMint) {
    throw new Error("Tokenized equity mint could not be resolved.");
  }

  const fundingMint = input.fundingAsset === "SOL" ? WSOL_MINT_ADDRESS : USDC_MINT_ADDRESS;
  const fundingDecimals = input.fundingAsset === "SOL" ? 9 : 6;
  const equityDecimals = 8;

  const client = new MarketDataClient();
  const [bars, basis] = await Promise.all([
    client.getPoolOhlcv(pool.poolAddress, input.timeframe),
    client.getBasisSnapshot(pool.poolAddress),
  ]);

  const absBasisBps = Math.abs(Math.round(basis.basisBps));
  const basisPassed = absBasisBps <= input.maxBasisBps;
  const latestClose = bars[bars.length - 1]?.close ?? basis.solanaPoolPriceUsd ?? 100;
  const equityUsdPrice = latestClose > 0 ? latestClose : 100;

  // Estimate live SOL/USD price via Jupiter dry quote (or safe fallback)
  let fundingUsdPrice = input.fundingAsset === "USDC" ? 1 : 140;
  let quoteSource: "jupiter-v1" | "spot-estimate" = "spot-estimate";
  let buyOutEquityPerOrder = input.orderUsd / equityUsdPrice;
  let sellOutFundingPerOrder = input.orderUsd / fundingUsdPrice;
  let buyPriceImpactBps: number | null = null;
  let sellPriceImpactBps: number | null = null;

  if (!input.skipNetworkQuotes) {
    if (input.fundingAsset === "SOL") {
      try {
        const solPriceQuote = await fetchJupiterQuote({
          inputMint: WSOL_MINT_ADDRESS,
          outputMint: USDC_MINT_ADDRESS,
          amountBaseUnits: 1_000_000_000,
          slippageBps: 50,
          instructionVersion: "V1",
        });
        const px = Number(solPriceQuote.outAmount) / 1_000_000;
        if (Number.isFinite(px) && px > 1) {
          fundingUsdPrice = px;
          sellOutFundingPerOrder = input.orderUsd / fundingUsdPrice;
        }
      } catch {
        // Fallback to default estimate
      }
    }

    const buyInBase = Math.max(
      1,
      Math.round((input.orderUsd / fundingUsdPrice) * Math.pow(10, fundingDecimals))
    );
    const sellInBase = Math.max(
      1,
      Math.round((input.orderUsd / equityUsdPrice) * Math.pow(10, equityDecimals))
    );

    const [buyQ, sellQ] = await Promise.all([
      fetchJupiterQuote({
        inputMint: fundingMint,
        outputMint: equityMint,
        amountBaseUnits: buyInBase,
        slippageBps: Math.min(35, Math.max(15, Math.floor(input.maxBasisBps * 0.4))),
        instructionVersion: "V1",
      }).catch(() => null),
      fetchJupiterQuote({
        inputMint: equityMint,
        outputMint: fundingMint,
        amountBaseUnits: sellInBase,
        slippageBps: Math.min(35, Math.max(15, Math.floor(input.maxBasisBps * 0.4))),
        instructionVersion: "V1",
      }).catch(() => null),
    ]);

    if (buyQ && Number(buyQ.outAmount) > 0) {
      buyOutEquityPerOrder = Number(buyQ.outAmount) / Math.pow(10, equityDecimals);
      buyPriceImpactBps = Math.round(Math.abs(Number(buyQ.priceImpactPct ?? 0)) * 10_000);
      quoteSource = "jupiter-v1";
    }
    if (sellQ && Number(sellQ.outAmount) > 0) {
      sellOutFundingPerOrder = Number(sellQ.outAmount) / Math.pow(10, fundingDecimals);
      sellPriceImpactBps = Math.round(Math.abs(Number(sellQ.priceImpactPct ?? 0)) * 10_000);
      quoteSource = "jupiter-v1";
    }
  }

  // Read live wallet balances when connected; otherwise use a clean reference snapshot
  let walletBalanceSource: "live" | "reference" = "reference";
  let startingBalances: SimulationBalances = {
    fundingSymbol: input.fundingAsset,
    fundingAmount:
      input.fundingAsset === "SOL"
        ? Number((Math.max(input.dailySpendCapUsd * 2, 10) / fundingUsdPrice).toFixed(4))
        : Number(Math.max(input.dailySpendCapUsd * 2, 10).toFixed(2)),
    equitySymbol: pool.ticker,
    equityAmount: Number((Math.max(input.dailySpendCapUsd * 1.5, 5) / equityUsdPrice).toFixed(5)),
  };

  if (input.ownerWallet && !input.skipNetworkQuotes) {
    const liveBal = await fetchLiveWalletBalances(
      input.ownerWallet,
      input.fundingAsset,
      equityMint,
      pool.ticker
    );
    if (liveBal) {
      startingBalances = liveBal;
      walletBalanceSource = "live";
    }
  }

  // Evaluate Pine script on live candles to infer two-way cycle shape & hold bars
  const candles = bars.map((b) => ({
    time: b.timestampSec,
    open: b.open,
    high: b.high,
    low: b.low,
    close: b.close,
    volume: b.volumeUsd,
  }));
  const evalRes = await runPineBacktestSandboxed(input.source, candles, {
    symbol: pool.pairLabel,
    timeframe: input.timeframe,
    timezone: "UTC",
    currency: "USDC",
  }).catch(() => null);

  const stepSec =
    input.frequencySec && input.frequencySec > 0
      ? input.frequencySec
      : TIMEFRAME_SEC[input.timeframe];
  const nowMs = Date.now();
  const scheduleLabel = formatScheduleLabel(input.frequencySec, input.timeframe);
  const totalFillsIn24hCap = Math.max(1, Math.floor(input.dailySpendCapUsd / input.orderUsd));

  const fundingPerOrder = input.orderUsd / fundingUsdPrice;
  const equityPerOrder = input.orderUsd / equityUsdPrice;

  const current: SimulationBalances = { ...startingBalances };
  const nodes: CycleSimulationNode[] = [];
  let stepCounter = 1;
  let totalSimulatedUsd = 0;
  let fillsExecuted = 0;

  // Node 01: Starting Wallet & Policy Snapshot
  nodes.push({
    step: stepCounter++,
    kind: "START",
    badge: walletBalanceSource === "live" ? "Live Wallet" : "Reference Wallet",
    timestampIso: new Date(nowMs).toISOString(),
    offsetLabel: "Now",
    headline: `${fmtAsset(current.fundingAmount, current.fundingSymbol)} · ${fmtAsset(
      current.equityAmount,
      current.equitySymbol
    )}`,
    detail: `Policy PDA cap $${input.dailySpendCapUsd.toFixed(2)}/24h · $${input.orderUsd.toFixed(
      2
    )}/fill · ±${input.maxBasisBps} bps (${scheduleLabel}).`,
    notionalUsd: null,
    assetDelta: null,
    balancesAfter: { ...current },
    quoteLabel: `Live basis: ${absBasisBps} bps`,
  });

  const pushTxLeg = (side: "BUY" | "SELL", offsetSec: number, triggerDetail: string): boolean => {
    const tsIso = new Date(nowMs + offsetSec * 1000).toISOString();

    if (!basisPassed) {
      nodes.push({
        step: stepCounter++,
        kind: "BLOCKED",
        badge: "Firewall Blocked",
        timestampIso: tsIso,
        offsetLabel: formatOffset(offsetSec),
        headline: `${side} halted by basis cap`,
        detail: `Live basis (${absBasisBps} bps) exceeds your ±${input.maxBasisBps} bps Policy PDA limit. Zero funds move.`,
        notionalUsd: input.orderUsd,
        assetDelta: null,
        balancesAfter: { ...current },
        quoteLabel: `Basis ${absBasisBps} > ${input.maxBasisBps} bps`,
      });
      return false;
    }

    if (side === "BUY") {
      if (current.fundingAmount + 1e-9 < fundingPerOrder) {
        nodes.push({
          step: stepCounter++,
          kind: "BLOCKED",
          badge: "Balance Limit",
          timestampIso: tsIso,
          offsetLabel: formatOffset(offsetSec),
          headline: `Insufficient ${current.fundingSymbol} for BUY`,
          detail: `Needs ${fmtAsset(fundingPerOrder, current.fundingSymbol)} ($${input.orderUsd.toFixed(
            2
          )}), wallet holds ${fmtAsset(current.fundingAmount, current.fundingSymbol)}.`,
          notionalUsd: input.orderUsd,
          assetDelta: null,
          balancesAfter: { ...current },
          quoteLabel: "Skipped before swap",
        });
        return false;
      }
      current.fundingAmount = Math.max(0, current.fundingAmount - fundingPerOrder);
      current.equityAmount += buyOutEquityPerOrder;
      totalSimulatedUsd += input.orderUsd;
      fillsExecuted += 1;

      nodes.push({
        step: stepCounter++,
        kind: "BUY",
        badge: `Buy ${pool.ticker}`,
        timestampIso: tsIso,
        offsetLabel: formatOffset(offsetSec),
        headline: `-${fmtAsset(fundingPerOrder, current.fundingSymbol)} → +${fmtAsset(
          buyOutEquityPerOrder,
          current.equitySymbol
        )}`,
        detail: triggerDetail,
        notionalUsd: input.orderUsd,
        assetDelta: `+${fmtAsset(buyOutEquityPerOrder, current.equitySymbol)}`,
        balancesAfter: { ...current },
        quoteLabel:
          quoteSource === "jupiter-v1"
            ? `Jupiter V1 dry quote${buyPriceImpactBps !== null ? ` · ${buyPriceImpactBps} bps impact` : ""}`
            : "Spot estimate",
      });
      return true;
    } else {
      if (current.equityAmount + 1e-9 < equityPerOrder) {
        nodes.push({
          step: stepCounter++,
          kind: "BLOCKED",
          badge: "Balance Limit",
          timestampIso: tsIso,
          offsetLabel: formatOffset(offsetSec),
          headline: `Insufficient ${current.equitySymbol} for SELL`,
          detail: `Needs ${fmtAsset(equityPerOrder, current.equitySymbol)} ($${input.orderUsd.toFixed(
            2
          )}), wallet holds ${fmtAsset(current.equityAmount, current.equitySymbol)}.`,
          notionalUsd: input.orderUsd,
          assetDelta: null,
          balancesAfter: { ...current },
          quoteLabel: "Skipped before swap",
        });
        return false;
      }
      current.equityAmount = Math.max(0, current.equityAmount - equityPerOrder);
      current.fundingAmount += sellOutFundingPerOrder;
      totalSimulatedUsd += input.orderUsd;
      fillsExecuted += 1;

      nodes.push({
        step: stepCounter++,
        kind: "SELL",
        badge: `Sell ${pool.ticker}`,
        timestampIso: tsIso,
        offsetLabel: formatOffset(offsetSec),
        headline: `-${fmtAsset(equityPerOrder, current.equitySymbol)} → +${fmtAsset(
          sellOutFundingPerOrder,
          current.fundingSymbol
        )}`,
        detail: triggerDetail,
        notionalUsd: input.orderUsd,
        assetDelta: `+${fmtAsset(sellOutFundingPerOrder, current.fundingSymbol)}`,
        balancesAfter: { ...current },
        quoteLabel:
          quoteSource === "jupiter-v1"
            ? `Jupiter V1 dry quote${sellPriceImpactBps !== null ? ` · ${sellPriceImpactBps} bps impact` : ""}`
            : "Spot estimate",
      });
      return true;
    }
  };

  if (input.tradeDirection === "AUTO") {
    // Determine entry side & hold bars from latest completed Pine trade (default: BUY -> SELL)
    const lastTrade =
      evalRes && evalRes.trades.length > 0 ? evalRes.trades[evalRes.trades.length - 1]! : null;
    const entrySide: "BUY" | "SELL" =
      lastTrade?.direction === "short" ? "SELL" : "BUY";
    const exitSide: "BUY" | "SELL" = entrySide === "BUY" ? "SELL" : "BUY";
    const rawHoldBars =
      lastTrade && lastTrade.exitTime > lastTrade.entryTime
        ? Math.max(1, Math.round((lastTrade.exitTime - lastTrade.entryTime) / TIMEFRAME_SEC[input.timeframe]))
        : 3;
    const holdBars = Math.min(12, Math.max(1, rawHoldBars));

    const leg1Ok = pushTxLeg(
      entrySide,
      stepSec,
      `Pine script ${entrySide === "BUY" ? "long entry" : "short entry"} signal ($${input.orderUsd.toFixed(
        2
      )}) routed through Policy PDA.`
    );

    if (leg1Ok && totalSimulatedUsd + input.orderUsd <= input.dailySpendCapUsd + 1e-6) {
      pushTxLeg(
        exitSide,
        stepSec * (1 + holdBars),
        `Pine script exit signal after ~${holdBars} ${holdBars === 1 ? "interval" : "intervals"} ($${input.orderUsd.toFixed(
          2
        )}) closing the cycle.`
      );
    }
  } else {
    // One-way Buy Only or Sell Only: simulate up to 4 fills in this cycle (clean 6-node serpentine)
    const plannedFills = Math.min(4, totalFillsIn24hCap);
    for (let i = 1; i <= plannedFills; i++) {
      const ok = pushTxLeg(
        input.tradeDirection,
        stepSec * i,
        `Scheduled fill ${i} of ${totalFillsIn24hCap} ($${input.orderUsd.toFixed(2)}) · Spent $${(
          i * input.orderUsd
        ).toFixed(2)} / $${input.dailySpendCapUsd.toFixed(2)}.`
      );
      if (!ok) break;
    }
  }

  // Final Summary Node
  const lastOffsetSec =
    nodes.length > 1
      ? Math.max(stepSec, Math.round((new Date(nodes[nodes.length - 1]!.timestampIso).getTime() - nowMs) / 1000))
      : stepSec;
  const fundingDelta = current.fundingAmount - startingBalances.fundingAmount;
  const equityDelta = current.equityAmount - startingBalances.equityAmount;
  const fmtSigned = (v: number, sym: string) => `${v >= 0 ? "+" : ""}${fmtAsset(v, sym)}`;
  const remainingInCap = Math.max(0, totalFillsIn24hCap - fillsExecuted);

  nodes.push({
    step: stepCounter++,
    kind: "SUMMARY",
    badge:
      !basisPassed
        ? "Firewall Protected"
        : remainingInCap === 0 && fillsExecuted > 0
        ? "24h Cap Reached"
        : "Cycle Complete",
    timestampIso: new Date(nowMs + lastOffsetSec * 1000).toISOString(),
    offsetLabel: formatOffset(lastOffsetSec),
    headline: `${fmtSigned(fundingDelta, current.fundingSymbol)} · ${fmtSigned(
      equityDelta,
      current.equitySymbol
    )}`,
    detail:
      remainingInCap > 0 && fillsExecuted > 0 && input.tradeDirection !== "AUTO"
        ? `Previewed ${fillsExecuted} of ${totalFillsIn24hCap} fills ($${totalSimulatedUsd.toFixed(
            2
          )} / $${input.dailySpendCapUsd.toFixed(2)} daily cap).`
        : `${fillsExecuted} simulated ${fillsExecuted === 1 ? "fill" : "fills"} · $${totalSimulatedUsd.toFixed(
            2
          )} / $${input.dailySpendCapUsd.toFixed(2)} 24h cap.`,
    notionalUsd: totalSimulatedUsd,
    assetDelta: `${fmtSigned(equityDelta, current.equitySymbol)}`,
    balancesAfter: { ...current },
    quoteLabel:
      walletBalanceSource === "live"
        ? "Grounded in live wallet balance"
        : "Connect wallet for live balances",
  });

  return {
    ticker: pool.ticker,
    fundingAsset: input.fundingAsset,
    tradeDirection: input.tradeDirection,
    scheduleLabel,
    walletBalanceSource,
    quoteSource,
    liveBasisBps: absBasisBps,
    maxBasisBps: input.maxBasisBps,
    basisPassed,
    fundingUsdPrice,
    equityUsdPrice,
    buyPriceImpactBps,
    sellPriceImpactBps,
    startingBalances,
    endingBalances: { ...current },
    totalFillsPlanned: fillsExecuted,
    totalFillsIn24hCap,
    totalSimulatedUsd: Number(totalSimulatedUsd.toFixed(2)),
    nodes,
    disclaimer:
      "Exact timing and asset deltas are simulated from your wallet balance and live Jupiter V1 dry quotes. Real execution slippage, gas fees, and future market prices cannot be predicted.",
  };
}
