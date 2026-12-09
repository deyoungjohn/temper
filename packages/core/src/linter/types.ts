export type LintSeverity = "ERROR" | "WARN";

export type LintRuleId =
  | "LOOKAHEAD_BIAS"
  | "REPAINTING_SECURITY"
  | "INTRABAR_MISMATCH"
  | "UNBOUNDED_RISK";

export interface LintDiagnostic {
  ruleId: LintRuleId;
  severity: LintSeverity;
  line: number;
  column: number;
  message: string;
  suggestion: string;
  snippet: string;
}

export interface LintReport {
  diagnostics: LintDiagnostic[];
  errorCount: number;
  warningCount: number;
  blocksLiveGate: boolean;
}
