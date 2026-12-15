"use client";

import type { GateEvaluationResult } from "@temper/core";
import { formatCriterionLimit, formatCriterionValue, formatHumanDateTime } from "@/lib/ui-labels";
import { AgentProgress } from "@/components/motion/agent-progress";
import { CopyableHash } from "@/components/ui/copyable-hash";

interface PreFlightGatePanelProps {
  evaluation: GateEvaluationResult | null;
  evaluating: boolean;
  errorMessage?: string | null;
  scriptEditedSincePass: boolean;
  onRunGate: () => void;
  onApplyPatchAndRetest: (patchedSource: string) => void;
}

export function PreFlightGatePanel({
  evaluation,
  evaluating,
  errorMessage,
  scriptEditedSincePass,
  onRunGate,
  onApplyPatchAndRetest,
}: PreFlightGatePanelProps) {
  const isUnlocked = Boolean(evaluation?.passed && evaluation.gatePass && !scriptEditedSincePass);

  return (
    <div className="rounded-xl border border-line bg-surface p-4">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-line pb-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-sm font-semibold text-fg">
              Dual-Window Preflight Gate (70% Dev / 30% Unseen Holdout)
            </h2>
            {evaluation || scriptEditedSincePass ? (
              <span
                className={`shrink-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                  isUnlocked
                    ? "border border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                    : "border border-rose-500/40 bg-rose-500/15 text-rose-300"
                }`}
              >
                {isUnlocked
                  ? "Allowed · Gate Pass (24h)"
                  : scriptEditedSincePass
                  ? "Locked · Script Edited"
                  : "Execution Locked"}
              </span>
            ) : null}
          </div>
          <p className="mt-1 text-xs font-caption text-muted">
            Cryptographically binds a 24h Gate Pass to the exact strategy fingerprint and immutable gate thresholds.
          </p>
        </div>

        {evaluating ? (
          <div className="inline-flex h-9 w-full items-center justify-center rounded-lg border border-line bg-bg-soft px-3 lg:w-auto">
            <AgentProgress label="Evaluating" compact />
          </div>
        ) : (
          <button
            type="button"
            disabled={evaluating}
            onClick={onRunGate}
            className="inline-flex h-9 w-full items-center justify-center rounded-control bg-accent px-4 text-xs font-semibold text-accent-ink transition hover:bg-accent-hover disabled:opacity-50 lg:w-auto"
          >
            Run Preflight Gate
          </button>
        )}
      </div>

      {errorMessage ? (
        <div className="mb-3 rounded-lg border border-rose-500/35 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200">
          {errorMessage}
        </div>
      ) : null}

      {!evaluation ? (
        <div className="rounded-lg border border-line bg-surface-2/60 p-4 text-xs text-muted">
          {evaluating ? (
            <AgentProgress label="Evaluating 30% unseen holdout" compact />
          ) : (
            <>
              Click <strong>Run Preflight Gate</strong> to evaluate all 7 criteria against the 30% unseen holdout window.
            </>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {/* Fingerprints & Dev vs Holdout Summary */}
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-lg border border-line bg-surface-2/60 p-3 text-xs">
              <div className="text-[11px] uppercase text-muted">Dev Window (70%)</div>
              <div className="mt-1 tabular-nums text-fg">
                {evaluation.devMetrics.closedTrades} trades ·{" "}
                {evaluation.devMetrics.netProfit >= 0 ? "+$" : "-$"}
                {Math.abs(evaluation.devMetrics.netProfit).toFixed(2)}
              </div>
            </div>
            <div className="rounded-lg border border-line bg-surface-2/60 p-3 text-xs">
              <div className="text-[11px] uppercase text-muted">Unseen Holdout (30%)</div>
              <div
                className={`mt-1 tabular-nums ${
                  evaluation.holdoutMetrics.netProfit >= 0 ? "text-emerald-300" : "text-rose-300"
                }`}
              >
                {evaluation.holdoutMetrics.closedTrades} trades ·{" "}
                {evaluation.holdoutMetrics.netProfit >= 0 ? "+$" : "-$"}
                {Math.abs(evaluation.holdoutMetrics.netProfit).toFixed(2)}
              </div>
            </div>
            <div className="rounded-lg border border-line bg-surface-2/60 p-3 text-xs">
              <div className="text-[11px] uppercase text-muted">Thresholds Fingerprint</div>
              <div className="mt-1 text-xs">
                <CopyableHash
                  value={evaluation.thresholdsFingerprint}
                  head={4}
                  tail={4}
                  label="Copy full thresholds fingerprint"
                />
              </div>
            </div>
          </div>

          {/* 7-Criteria Scorecard */}
          <div
            tabIndex={0}
            role="region"
            aria-label="Preflight gate 7-criteria scorecard"
            className="overflow-x-auto rounded-lg border border-line"
          >
            <table className="w-full text-left text-xs">
              <caption className="sr-only">Preflight gate 7-criteria scorecard</caption>
              <thead className="border-b border-line bg-bg/70 text-[11px] uppercase text-muted">
                <tr>
                  <th scope="col" className="px-3 py-2">Criterion</th>
                  <th scope="col" className="px-3 py-2 text-right">Actual</th>
                  <th scope="col" className="px-3 py-2 text-right">Limit</th>
                  <th scope="col" className="px-3 py-2 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {evaluation.criteria.map((c) => (
                  <tr key={c.id}>
                    <td className="px-3 py-2 text-fg">{c.label}</td>
                    <td className="px-3 py-2 text-right tabular-nums text-fg">
                      {formatCriterionValue(c.actual, c.unit)}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums text-muted">
                      {formatCriterionLimit(c.operator, c.threshold, c.unit)}
                    </td>
                    <td className="px-3 py-2 text-right">
                      <span
                        className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                          c.passed
                            ? "bg-emerald-500/15 text-emerald-300"
                            : "bg-rose-500/15 text-rose-300"
                        }`}
                      >
                        {c.passed ? "Pass" : "Fail"}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Diagnosis + 3-Line Patch Diff */}
          {!evaluation.passed && evaluation.diagnosis.length > 0 && (
            <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-xs">
              <div className="font-semibold text-rose-300">Holdout Failure Diagnosis</div>
              <ul className="mt-1.5 list-disc space-y-1 pl-4 text-fg">
                {evaluation.diagnosis.map((d, idx) => (
                  <li key={idx}>{d}</li>
                ))}
              </ul>

              {evaluation.suggestedPatch && (
                <div className="mt-3 rounded border border-line bg-surface-2/80 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-sky-300">
                      {evaluation.suggestedPatch.title}
                    </span>
                    <button
                      type="button"
                      disabled={evaluating}
                      onClick={() => onApplyPatchAndRetest(evaluation.suggestedPatch!.patchedSource)}
                      className="rounded bg-emerald-600 px-3 py-1 text-xs font-semibold text-fg transition hover:bg-emerald-500"
                    >
                      Apply 3-Line Diff &amp; Re-Test Unseen Holdout
                    </button>
                  </div>
                  <p className="mt-1 text-[11px] font-caption text-muted">
                    {evaluation.suggestedPatch.summary}
                  </p>
                  <pre className="mt-2 overflow-x-auto rounded bg-surface p-2 text-[11px] text-emerald-300">
                    {evaluation.suggestedPatch.addedLines.join("\n")}
                  </pre>
                </div>
              )}
            </div>
          )}

          {/* Minted Gate Pass */}
          {evaluation.gatePass && !scriptEditedSincePass && (
            <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-200">
              <div className="font-semibold text-emerald-300">
                Cryptographic Gate Pass Minted
              </div>
              <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-fg">
                <span className="inline-flex items-center gap-1.5">
                  <span className="text-muted">Pass ID:</span>
                  <CopyableHash
                    value={evaluation.gatePass.id}
                    head={4}
                    tail={4}
                    label="Copy Gate Pass ID"
                  />
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="text-muted">.pine SHA-256:</span>
                  <CopyableHash
                    value={evaluation.gatePass.scriptSha256}
                    head={4}
                    tail={4}
                    label="Copy .pine SHA-256"
                  />
                </span>
                <span className="text-muted">
                  Expires {formatHumanDateTime(evaluation.gatePass.expiresAt)}
                </span>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
