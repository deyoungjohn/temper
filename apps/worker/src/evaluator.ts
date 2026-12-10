import {
  ALLOWLISTED_XSTOCKS_MINTS,
  USDC_MINT,
  createCompactMemoReceipt,
  evaluateRiskFirewall,
  findVerifiedPool,
  runPineBacktest,
  type BlockedTradeRecord,
  type ClmmDepthLadder,
  type FirewallDecision,
  type GatePass,
  type LiveMarketSnapshot,
  type OhlcvBar,
  type PineCandle,
  type RiskPolicy,
  type TemperMemoReceipt,
} from "@temper/core";

export interface DeployedStrategyConfig {
  strategyId: string;
  poolAddress: string;
  source: string;
  thresholdsFingerprint: string;
  gatePass: GatePass | null;
  notionalUsd: number;
  policy?: Partial<RiskPolicy>;
}

export interface ClosedBarEvalOutput {
  evaluatedAt: string;
  signalDetected: "BUY" | "SELL" | "NONE";
  firewallDecision?: FirewallDecision;
  memoReceipt?: TemperMemoReceipt;
}

export class HeadlessBarEvaluator {
  private static readonly MAX_BLOCKED_LOG = 500;
  readonly blockedLog: BlockedTradeRecord[] = [];

  evaluateClosedBars(params: {
    strategy: DeployedStrategyConfig;
    bars: OhlcvBar[];
    market: LiveMarketSnapshot;
    ladder: ClmmDepthLadder;
  }): ClosedBarEvalOutput {
    const { strategy, bars, market, ladder } = params;
    const pool = findVerifiedPool(strategy.poolAddress);
    const candles: PineCandle[] = bars.map((b) => ({
      time: b.timestampSec,
      open: b.open,
      high: b.high,
      low: b.low,
      close: b.close,
      volume: b.volumeUsd,
    }));

    const sim = runPineBacktest(strategy.source, candles, {
      symbol: pool?.pairLabel ?? "NVDAx/USDC",
      timeframe: "1h",
      timezone: "UTC",
      currency: "USDC",
    });

    const lastBar = bars[bars.length - 1];
    const lastTrade = sim.trades[sim.trades.length - 1];
    let signalDetected: "BUY" | "SELL" | "NONE" = "NONE";

    if (lastBar) {
      // OpenPineScript records newly opened positions in `sim.position` (`openPosition`)
      // before `strategy.close()` moves them into `sim.trades`.
      if (sim.openPosition && sim.openPosition.entryTime === lastBar.timestampSec) {
        signalDetected = sim.openPosition.size > 0 ? "BUY" : "SELL";
      } else if (lastTrade) {
        if (lastTrade.exitTime === lastBar.timestampSec) {
          signalDetected = lastTrade.direction === "long" ? "SELL" : "BUY";
        } else if (lastTrade.entryTime === lastBar.timestampSec) {
          signalDetected = lastTrade.direction === "long" ? "BUY" : "SELL";
        }
      }
    }

    if (signalDetected === "NONE" || !lastBar) {
      return {
        evaluatedAt: new Date(market.nowMs ?? Date.now()).toISOString(),
        signalDetected: "NONE",
      };
    }

    const baseMint =
      (pool ? ALLOWLISTED_XSTOCKS_MINTS[pool.ticker] : undefined) ??
      ALLOWLISTED_XSTOCKS_MINTS.NVDAx!;

    const decision = evaluateRiskFirewall(
      {
        strategyId: strategy.strategyId,
        poolAddress: strategy.poolAddress,
        inputMint: signalDetected === "BUY" ? USDC_MINT : baseMint,
        outputMint: signalDetected === "BUY" ? baseMint : USDC_MINT,
        direction: signalDetected,
        notionalUsd: strategy.notionalUsd,
        signalPriceUsd: lastBar.close,
        simulatedPriceUsd: Number(
          (lastBar.close * (1 + market.estimatedSlippageBps / 10_000)).toFixed(4)
        ),
        mode: "AUTO",
        source: strategy.source,
        thresholdsFingerprint: strategy.thresholdsFingerprint,
      },
      strategy.gatePass,
      market,
      ladder,
      strategy.policy
    );

    if (!decision.allowed && decision.blockedRecord) {
      if (this.blockedLog.length >= HeadlessBarEvaluator.MAX_BLOCKED_LOG) {
        this.blockedLog.shift();
      }
      this.blockedLog.push(decision.blockedRecord);
      return {
        evaluatedAt: new Date(market.nowMs ?? Date.now()).toISOString(),
        signalDetected,
        firewallDecision: decision,
      };
    }

    const memoReceipt = createCompactMemoReceipt({
      pool: strategy.poolAddress,
      scriptSha256: strategy.gatePass?.scriptSha256 ?? "unverified",
      gatePassId: strategy.gatePass?.id ?? "none",
      thresholdsFingerprint: strategy.thresholdsFingerprint,
      signalPriceUsd: lastBar.close,
      simPriceUsd: Number(
        (lastBar.close * (1 + market.estimatedSlippageBps / 10_000)).toFixed(4)
      ),
      jupPriceUsd: Number(
        (lastBar.close * (1 + (decision.twapPlan?.slicedImpactBps ?? market.estimatedSlippageBps) / 10_000)).toFixed(4)
      ),
      dragBps: decision.twapPlan?.slicedImpactBps ?? market.estimatedSlippageBps,
      basisBps: market.basisBps,
      mode: "auto",
    });

    return {
      evaluatedAt: new Date(market.nowMs ?? Date.now()).toISOString(),
      signalDetected,
      firewallDecision: decision,
      memoReceipt,
    };
  }
}
