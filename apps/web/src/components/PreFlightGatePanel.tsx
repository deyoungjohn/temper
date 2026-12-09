"use client";

import type { GateEvaluationResult } from "@temper/core";

interface PreFlightGatePanelProps {
  evaluation: GateEvaluationResult | null;
  evaluating: boolean;
  scriptEditedSincePass: boolean;
  onRunGate: () => void;
  onApplyPatchAndRetest: (patchedSource: string) => void;
}

export function PreFlightGatePanel({
  evaluation,
  evaluating,
  scriptEditedSincePass,
  onRunGate,
  onApplyPatchAndRetest,
}: PreFlightGatePanelProps) {
  const isUnlocked = Boolean(evaluation?.passed && evaluation.gatePass && !scriptEditedSincePass);

  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-4">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
        <div>
          <div className="flex items-center gap-2.5">
            <h3 className="text-sm font-semibold text-white">
              Dual-Window Pre-Flight Gate (70% Dev / 30% Unseen Holdout)
            </h3>
            <span
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                isUnlocked
                  ? "border border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                  : "border border-rose-500/40 bg-rose-500/15 text-rose-300"
              }`}
            >
              {isUnlocked
                ? "GATE_PASS UNLOCKED (24h TTL)"
                : scriptEditedSincePass
                ? "LOCKED · SCRIPT EDITED"
                : evaluation
                ? "EXECUTION LOCKED (FAIL)"
                : "EXECUTION LOCKED"}
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-400">
            Cryptographically binds a 24h GATE_PASS to the exact .pine SHA-256 and immutable thresholds fingerprint.
          </p>
        </div>

        <button
          type="button"
          disabled={evaluating}
          onClick={onRunGate}
          className="rounded-lg bg-sky-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-sky-500 disabled:opacity-50"
        >
          {evaluating ? "Evaluating Holdout..." : "Run Pre-Flight Gate"}
        </button>
      </div>

      {!evaluation ? (
        <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-4 text-xs text-slate-400">
          Click <strong>Run Pre-Flight Gate</strong> to evaluate all 7 criteria against the 30% unseen holdout window.
        </div>
      ) : (
        <div className="space-y-4">
          {/* Fingerprints & Dev vs Holdout Summary */}
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-3 text-xs">
              <div className="text-[11px] uppercase text-slate-400">Dev Window (70%)</div>
              <div className="mt-1 font-mono text-slate-200">
                {evaluation.devMetrics.closedTrades} trades ·{" "}
                {evaluation.devMetrics.netProfit >= 0 ? "+" : ""}$
                {evaluation.devMetrics.netProfit.toFixed(2)}
              </div>
            </div>
            <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-3 text-xs">
              <div className="text-[11px] uppercase text-slate-400">Unseen Holdout (30%)</div>
              <div
                className={`mt-1 font-mono ${
                  evaluation.holdoutMetrics.netProfit >= 0 ? "text-emerald-300" : "text-rose-300"
                }`}
              >
                {evaluation.holdoutMetrics.closedTrades} trades ·{" "}
                {evaluation.holdoutMetrics.netProfit >= 0 ? "+" : ""}$
                {evaluation.holdoutMetrics.netProfit.toFixed(2)}
              </div>
            </div>
            <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-3 text-xs">
              <div className="text-[11px] uppercase text-slate-400">Thresholds Fingerprint</div>
              <div className="mt-1 truncate font-mono text-[11px] text-sky-300">
                {evaluation.thresholdsFingerprint.slice(0, 16)}...
              </div>
            </div>
          </div>

          {/* 7-Criteria Scorecard */}
          <div className="overflow-x-auto rounded-lg border border-slate-800">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-800 bg-slate-950/70 text-[11px] uppercase text-slate-400">
                <tr>
                  <th className="px-3 py-2">Criterion</th>
                  <th className="px-3 py-2 text-right">Actual</th>
                  <th className="px-3 py-2 text-right">Limit</th>
                  <th className="px-3 py-2 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {evaluation.criteria.map((c) => (
                  <tr key={c.id}>
                    <td className="px-3 py-2 text-slate-200">{c.label}</td>
                    <td className="px-3 py-2 text-right font-mono text-slate-200">
                      {c.unit === "USD" ? `$${c.actual.toLocaleString()}` : `${c.actual} ${c.unit}`}
                    </td>
                    <td className="px-3 py-2 text-right font-mono text-slate-400">
                      {c.operator}{" "}
                      {c.unit === "USD" ? `$${c.threshold.toLocaleString()}` : `${c.threshold}`}
                    </td>
                    <td className="px-3 py-2 text-right">
                      <span
                        className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold ${
                          c.passed
                            ? "bg-emerald-500/15 text-emerald-300"
                            : "bg-rose-500/15 text-rose-300"
                        }`}
                      >
                        {c.passed ? "PASS" : "FAIL"}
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
              <ul className="mt-1.5 list-disc space-y-1 pl-4 text-slate-200">
                {evaluation.diagnosis.map((d, idx) => (
                  <li key={idx}>{d}</li>
                ))}
              </ul>

              {evaluation.suggestedPatch && (
                <div className="mt-3 rounded border border-slate-700 bg-slate-950/80 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-sky-300">
                      {evaluation.suggestedPatch.title}
                    </span>
                    <button
                      type="button"
                      disabled={evaluating}
                      onClick={() => onApplyPatchAndRetest(evaluation.suggestedPatch!.patchedSource)}
                      className="rounded bg-emerald-600 px-3 py-1 text-xs font-semibold text-white transition hover:bg-emerald-500"
                    >
                      Apply 3-Line Diff &amp; Re-Test Unseen Holdout
                    </button>
                  </div>
                  <p className="mt-1 text-[11px] text-slate-400">
                    {evaluation.suggestedPatch.summary}
                  </p>
                  <pre className="mt-2 overflow-x-auto rounded bg-slate-900 p-2 font-mono text-[11px] text-emerald-300">
                    {evaluation.suggestedPatch.addedLines.join("\n")}
                  </pre>
                </div>
              )}
            </div>
          )}

          {/* Minted GATE_PASS */}
          {evaluation.gatePass && !scriptEditedSincePass && (
            <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-200">
              <div className="font-semibold text-emerald-300">
                Cryptographic GATE_PASS Minted ({evaluation.gatePass.id})
              </div>
              <div className="mt-1 font-mono text-[11px] text-slate-300">
                .pine SHA-256: {evaluation.gatePass.scriptSha256.slice(0, 24)}... · Expires:{" "}
                {evaluation.gatePass.expiresAt}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
