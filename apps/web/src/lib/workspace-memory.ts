"use client";

import type { GateEvaluationResult, OhlcvTimeframe } from "@temper/core";
import type { PineExecutionResult } from "@temper/core/pine";

export const CUSTOM_PINE_PRESET_ID = "__custom__";

export interface BacktesterMemoryState {
  poolAddress: string;
  timeframe: OhlcvTimeframe;
  presetId: string;
  source: string;
  customName: string | null;
  execResult: PineExecutionResult | null;
  workerDurationMs: number | null;
  gateEval: GateEvaluationResult | null;
  lastEvaluatedSource: string | null;
}

export interface TerminalMemoryState {
  poolAddress: string;
  timeframe: OhlcvTimeframe;
  presetId: string;
  source: string;
  strategyName: string;
  uploadedName: string | null;
}

export interface PendingBacktesterReplay {
  poolAddress: string;
  timeframe: OhlcvTimeframe;
  presetId: string;
  source: string;
  customName: string | null;
  autoPlay: boolean;
}

/**
 * In-memory client store shared across App Router route transitions
 * (Backtester <-> Terminal <-> Markets <-> Firewall).
 * Persists custom scripts, settings, and replay handoffs across client
 * navigation and automatically resets on a full browser page reload.
 */
interface WorkspaceMemoryStore {
  backtester: BacktesterMemoryState | null;
  terminal: TerminalMemoryState | null;
  pendingReplay: PendingBacktesterReplay | null;
}

const memoryStore: WorkspaceMemoryStore = {
  backtester: null,
  terminal: null,
  pendingReplay: null,
};

export function getBacktesterMemory(): BacktesterMemoryState | null {
  return memoryStore.backtester;
}

export function setBacktesterMemory(state: BacktesterMemoryState): void {
  memoryStore.backtester = state;
}

export function getTerminalMemory(): TerminalMemoryState | null {
  return memoryStore.terminal;
}

export function setTerminalMemory(state: TerminalMemoryState): void {
  memoryStore.terminal = state;
}

export function queueBacktesterReplay(payload: PendingBacktesterReplay): void {
  memoryStore.pendingReplay = payload;
}

export function consumePendingBacktesterReplay(): PendingBacktesterReplay | null {
  const next = memoryStore.pendingReplay;
  memoryStore.pendingReplay = null;
  return next;
}
