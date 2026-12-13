import { parentPort, workerData } from "node:worker_threads";
import { runPineBacktest } from "./runner.js";
import type { PineCandle, PineRunOptions } from "./types.js";

interface SandboxWorkerPayload {
  source: string;
  candles: PineCandle[];
  options?: PineRunOptions;
}

if (parentPort) {
  try {
    const payload = workerData as SandboxWorkerPayload;
    const result = runPineBacktest(payload.source, payload.candles, payload.options);
    parentPort.postMessage({ ok: true, result });
  } catch (err) {
    parentPort.postMessage({
      ok: false,
      error: err instanceof Error ? err.message : String(err),
    });
  }
}
