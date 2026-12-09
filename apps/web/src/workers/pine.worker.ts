import { lintPineScript, type LintReport } from "@temper/core/linter";
import {
  runPineBacktest,
  type PineCandle,
  type PineExecutionResult,
  type PineRunOptions,
} from "@temper/core/pine";

export interface PineWorkerRequest {
  id: number;
  source: string;
  candles: PineCandle[];
  options?: PineRunOptions;
}

export interface PineWorkerResponse {
  id: number;
  lint: LintReport;
  result: PineExecutionResult;
  durationMs: number;
}

self.onmessage = (event: MessageEvent<PineWorkerRequest>) => {
  const { id, source, candles, options } = event.data;
  const startedAt = performance.now();

  const lint = lintPineScript(source);
  const result = runPineBacktest(source, candles, options);

  const response: PineWorkerResponse = {
    id,
    lint,
    result,
    durationMs: Math.round((performance.now() - startedAt) * 100) / 100,
  };

  self.postMessage(response);
};
