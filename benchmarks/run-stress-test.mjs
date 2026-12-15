import fs from "node:fs";
import path from "node:path";
import {
  MarketDataClient,
  lintPineScript,
  runPineBacktest,
  evaluatePreFlightGate,
} from "../packages/core/dist/index.js";

const CORPUS_DIR = path.resolve(process.cwd(), "benchmarks", "pine-corpus");
const NVDAX_POOL = "49iMatQtoyabsYAQc8GafVq6aeBFVDxSRH44oiatyyw6";

function walkPine(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkPine(full, out);
    } else if (entry.name.endsWith(".pine")) {
      out.push(full);
    }
  }
  return out;
}

async function main() {
  const files = walkPine(CORPUS_DIR).sort();
  if (files.length === 0) {
    console.error("No .pine files found in benchmarks/pine-corpus");
    process.exit(1);
  }

  const md = new MarketDataClient();
  const bars = await md.getPoolOhlcv(NVDAX_POOL, "1h");
  const basis = await md.getBasisSnapshot(NVDAX_POOL);
  const candles = bars.map((b) => ({
    time: b.timestampSec,
    open: b.open,
    high: b.high,
    low: b.low,
    close: b.close,
    volume: b.volumeUsd,
  }));

  console.log(
    `[temper-benchmark] Running ${files.length} Pine scripts on ${bars.length} NVDAx 1h bars (source=${md.hasLiveApiKey ? "coingecko-live" : "deterministic-fixture"}, basis=${basis.basisBps} bps)`
  );

  let runtimeOk = 0;
  let lintErrorFiles = 0;
  let lintWarningFiles = 0;
  let gatePass = 0;
  let gateFail = 0;
  let patchOffered = 0;
  let patchFlippedToPass = 0;

  for (const file of files) {
    const source = fs.readFileSync(file, "utf8");
    const lint = lintPineScript(source);
    if (lint.errorCount > 0) lintErrorFiles++;
    if (lint.warningCount > 0) lintWarningFiles++;

    let run;
    try {
      run = runPineBacktest(source, candles, { symbol: "NVDAx/USDC", timeframe: "1h" });
    } catch {
      continue;
    }

    if (!run.ok || run.compileErrors.length > 0 || run.runtimeErrors.length > 0) {
      continue;
    }
    runtimeOk++;

    const gate = evaluatePreFlightGate({
      source,
      bars,
      poolAddress: NVDAX_POOL,
      poolLiquidityUsd: 2_310_000,
      basisBps: basis.basisBps,
      timeframe: "1h",
    });

    if (gate.passed) {
      gatePass++;
    } else {
      gateFail++;
      if (gate.suggestedPatch) {
        patchOffered++;
        try {
          const reGate = evaluatePreFlightGate({
            source: gate.suggestedPatch.patchedSource,
            bars,
            poolAddress: NVDAX_POOL,
            poolLiquidityUsd: 2_310_000,
            basisBps: basis.basisBps,
            timeframe: "1h",
          });
          if (reGate.passed) patchFlippedToPass++;
        } catch {
          // ignore
        }
      }
    }
  }

  console.log(
    JSON.stringify(
      {
        totalFiles: files.length,
        runtimeOk,
        compileSuccessPct: Number(((runtimeOk / files.length) * 100).toFixed(1)),
        lintErrorFiles,
        lintWarningFiles,
        gatePass,
        gateFail,
        patchOffered,
        patchFlippedToPass,
      },
      null,
      2
    )
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
