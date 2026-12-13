import { existsSync } from "node:fs";
import { resolve } from "node:path";
import type { PineExecutionResult, PineCandle, PineRunOptions } from "./types.js";

export const DEFAULT_PINE_TIMEOUT_MS = 4_000;

export class PineExecutionTimeoutError extends Error {
  readonly timeoutMs: number;
  constructor(timeoutMs: number) {
    super(`Pine script execution exceeded the ${timeoutMs}ms sandbox timeout.`);
    this.name = "PineExecutionTimeoutError";
    this.timeoutMs = timeoutMs;
  }
}

function resolveSandboxWorkerPath(): string {
  const candidates = [
    resolve(process.cwd(), "packages/core/dist/pine/sandbox-worker.js"),
    resolve(process.cwd(), "../../packages/core/dist/pine/sandbox-worker.js"),
    resolve(process.cwd(), "dist/pine/sandbox-worker.js"),
  ];

  for (const p of candidates) {
    try {
      if (existsSync(p)) {
        return p;
      }
    } catch {
      // Try next candidate
    }
  }
  throw new Error(
    "Unable to locate compiled sandbox-worker.js; ensure @temper/core is built before running sandboxed Pine evaluations."
  );
}

interface WorkerResponse {
  ok: boolean;
  result?: PineExecutionResult;
  error?: string;
}

/**
 * Executes `runPineBacktest` inside an isolated Node `worker_threads` worker with a hard
 * wall-clock timeout (`worker.terminate()`), preventing adversarial or runaway Pine scripts
 * from blocking the API/worker event loop (F-12).
 */
export async function runPineBacktestSandboxed(
  source: string,
  candles: PineCandle[],
  options?: PineRunOptions,
  timeoutMs: number = DEFAULT_PINE_TIMEOUT_MS
): Promise<PineExecutionResult> {
  const workerPath = resolveSandboxWorkerPath();
  const boundedTimeout = Math.max(50, Math.min(30_000, Math.floor(timeoutMs)));

  // Dynamic specifier prevents Next.js Turbopack/Webpack from statically globbing worker_threads.
  const wtSpecifier = "node:" + "worker_threads";
  const workerThreads = (await import(/* webpackIgnore: true */ wtSpecifier)) as typeof import("node:worker_threads");

  return new Promise<PineExecutionResult>((resolvePromise, rejectPromise) => {
    let settled = false;
    const NodeWorker = workerThreads.Worker;
    const worker = new NodeWorker(workerPath, {
      workerData: { source, candles, options },
    });

    const finish = (cb: () => void) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      cb();
    };

    const timer = setTimeout(() => {
      finish(() => {
        void worker.terminate();
        rejectPromise(new PineExecutionTimeoutError(boundedTimeout));
      });
    }, boundedTimeout);
    timer.unref?.();

    worker.once("message", (msg: WorkerResponse) => {
      finish(() => {
        void worker.terminate();
        if (msg.ok && msg.result) {
          resolvePromise(msg.result);
        } else {
          rejectPromise(new Error(msg.error ?? "Sandboxed Pine backtest failed."));
        }
      });
    });

    worker.once("error", (err) => {
      finish(() => {
        void worker.terminate();
        rejectPromise(err);
      });
    });

    worker.once("exit", (code) => {
      if (!settled) {
        finish(() => {
          rejectPromise(new Error(`Pine sandbox worker exited unexpectedly with code ${code}.`));
        });
      }
    });
  });
}
