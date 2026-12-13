"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "motion/react";
import {
  Check,
  Copy,
  ExternalLink,
  FileCode2,
  ShieldAlert,
  ShieldCheck,
  Upload,
  X,
} from "lucide-react";
import type { LintReport } from "@temper/core";
import type { PineExecutionResult } from "@temper/core/pine";
import { validatePineUploadFile } from "@/lib/pine-file-validation";
import { playTabTick } from "@/lib/sound";

interface PineCodeEditorProps {
  source: string;
  onChange: (next: string) => void;
  lintReport: LintReport;
  compileErrors: PineExecutionResult["compileErrors"];
  presetName?: string;
  onImportFile?: (content: string, fileName: string) => void;
}

const KEYWORDS = new Set([
  "if",
  "else",
  "for",
  "to",
  "by",
  "while",
  "switch",
  "and",
  "or",
  "not",
  "true",
  "false",
  "na",
  "var",
  "varip",
  "strategy",
  "indicator",
  "input",
  "plot",
  "plotshape",
  "hline",
  "fill",
  "alertcondition",
  "color",
  "ta",
  "math",
  "request",
  "barstate",
]);

const BUILTINS = new Set([
  "close",
  "open",
  "high",
  "low",
  "volume",
  "hl2",
  "hlc3",
  "ohlc4",
  "time",
  "hour",
  "minute",
  "dayofweek",
  "dayofmonth",
  "bar_index",
]);

function highlightPineLine(line: string): Array<{ text: string; className: string }> {
  // Handle full-line or trailing comment
  const commentIdx = line.indexOf("//");
  const codePart = commentIdx >= 0 ? line.slice(0, commentIdx) : line;
  const commentPart = commentIdx >= 0 ? line.slice(commentIdx) : "";

  const tokens: Array<{ text: string; className: string }> = [];
  const regex =
    /("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|#[0-9a-fA-F]{3,8}\b|\b\d+(?:\.\d+)?\b|\b[A-Za-z_][A-Za-z0-9_]*\b|[^\sA-Za-z0-9_"#']+|\s+)/g;

  let match: RegExpExecArray | null;
  while ((match = regex.exec(codePart)) !== null) {
    const t = match[0];
    if (t.startsWith('"') || t.startsWith("'")) {
      tokens.push({ text: t, className: "text-[#089981]" });
    } else if (t.startsWith("#") && /^#[0-9a-fA-F]{3,8}$/.test(t)) {
      tokens.push({ text: t, className: "text-[#fb8c00]" });
    } else if (/^\d/.test(t)) {
      tokens.push({ text: t, className: "text-[#fb8c00]" });
    } else if (KEYWORDS.has(t)) {
      tokens.push({ text: t, className: "text-[#5b9cf6] font-medium" });
    } else if (BUILTINS.has(t)) {
      tokens.push({ text: t, className: "text-[#c084fc]" });
    } else {
      tokens.push({ text: t, className: "text-fg" });
    }
  }

  if (commentPart) {
    tokens.push({ text: commentPart, className: "text-muted" });
  }
  if (tokens.length === 0) {
    tokens.push({ text: " ", className: "" });
  }
  return tokens;
}

export function PineCodeEditor({
  source,
  onChange,
  lintReport,
  compileErrors,
  presetName,
  onImportFile,
}: PineCodeEditorProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const preRef = useRef<HTMLPreElement | null>(null);
  const gutterRef = useRef<HTMLDivElement | null>(null);

  const [copied, setCopied] = useState(false);
  const [cursor, setCursor] = useState({ line: 1, col: 1 });
  const [diagnosticsOpen, setDiagnosticsOpen] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);

  const lines = useMemo(() => source.split("\n"), [source]);
  const highlightedLines = useMemo(
    () => lines.map((l) => highlightPineLine(l)),
    [lines]
  );

  const lineSeverityMap = useMemo(() => {
    const map = new Map<number, "ERROR" | "WARN">();
    for (const d of lintReport.diagnostics) {
      const prev = map.get(d.line);
      if (!prev || d.severity === "ERROR") {
        map.set(d.line, d.severity);
      }
    }
    return map;
  }, [lintReport]);

  const totalIssues = lintReport.diagnostics.length + compileErrors.length;

  useEffect(() => {
    if (!diagnosticsOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setDiagnosticsOpen(false);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [diagnosticsOpen]);

  const syncScroll = () => {
    const ta = textareaRef.current;
    if (!ta) return;
    if (preRef.current) {
      preRef.current.scrollTop = ta.scrollTop;
      preRef.current.scrollLeft = ta.scrollLeft;
    }
    if (gutterRef.current) {
      gutterRef.current.scrollTop = ta.scrollTop;
    }
  };

  const updateCursor = () => {
    const ta = textareaRef.current;
    if (!ta) return;
    const before = ta.value.slice(0, ta.selectionStart);
    const parts = before.split("\n");
    setCursor({ line: parts.length, col: (parts[parts.length - 1]?.length ?? 0) + 1 });
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Tab") {
      e.preventDefault();
      const ta = e.currentTarget;
      const start = ta.selectionStart;
      const end = ta.selectionEnd;
      const next = source.slice(0, start) + "    " + source.slice(end);
      onChange(next);
      requestAnimationFrame(() => {
        ta.selectionStart = ta.selectionEnd = start + 4;
        updateCursor();
      });
    }
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(source);
      playTabTick();
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // ignore clipboard errors
    }
  };

  const parsedScriptTitle = useMemo(() => {
    const match = /\b(?:strategy|indicator)\s*\(\s*(?:title\s*=\s*)?["']([^"']+)["']/.exec(source);
    return match?.[1]?.trim() || "";
  }, [source]);

  const handleFileImport = async (file: File | null | undefined) => {
    setImportError(null);
    const result = await validatePineUploadFile(file);
    if (!result.ok || !result.content || !result.fileName) {
      setImportError(result.error ?? "Invalid .pine file.");
      return;
    }
    playTabTick();
    if (onImportFile) {
      onImportFile(result.content, result.fileName);
    } else {
      onChange(result.content);
    }
  };

  const effectiveTitle = parsedScriptTitle || presetName || "custom-strategy";
  const fileSlug = `${effectiveTitle
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 32) || "custom-strategy"}.pine`;

  return (
    <div
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        const file = e.dataTransfer.files?.[0];
        if (file) void handleFileImport(file);
      }}
      className="flex h-[520px] max-h-[520px] min-h-0 flex-col overflow-hidden rounded-card border border-line bg-surface shadow-card lg:absolute lg:inset-0 lg:h-auto lg:max-h-none"
    >
      {/* IDE Tab Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-bg-soft/80 px-2.5 py-2">
        <div className="flex min-w-[180px] flex-1 items-center gap-1.5">
          <div className="hidden items-center gap-1 2xl:flex" aria-hidden="true">
            <span className="h-2.5 w-2.5 rounded-full bg-danger/70" />
            <span className="h-2.5 w-2.5 rounded-full bg-warn/70" />
            <span className="h-2.5 w-2.5 rounded-full bg-success/70" />
          </div>
          <div className="flex min-w-0 max-w-full items-center gap-1.5 overflow-hidden rounded-[7px] border border-line bg-surface px-2 py-1 text-xs font-medium text-fg">
            <FileCode2 className="size-3.5 shrink-0 text-accent" />
            <span className="truncate text-[11px]" title={fileSlug}>{fileSlug}</span>
            <span className="shrink-0 rounded bg-info-bg px-1.5 py-0.5 text-[10px] font-semibold text-info">
              v5
            </span>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <input
            ref={fileInputRef}
            type="file"
            accept=".pine"
            aria-label="Import TradingView Pine Script file"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              void handleFileImport(file);
              e.target.value = "";
            }}
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            title="Import TradingView .pine script"
            className="inline-flex h-7 items-center gap-1 rounded-[7px] border border-line bg-surface px-2 text-[11px] font-medium text-muted transition-colors hover:text-fg"
          >
            <Upload className="size-3" />
            <span>Import .pine</span>
          </button>

          <button
            type="button"
            onClick={handleCopy}
            title="Copy Pine Script"
            className="inline-flex h-7 items-center gap-1 rounded-[7px] border border-line bg-surface px-2 text-[11px] font-medium text-muted transition-colors hover:text-fg"
          >
            {copied ? (
              <>
                <Check className="size-3 text-success" />
                <span className="text-success">Copied</span>
              </>
            ) : (
              <>
                <Copy className="size-3" />
                <span>Copy</span>
              </>
            )}
          </button>

          <span
            className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${
              lintReport.blocksLiveGate
                ? "bg-danger-bg text-danger"
                : lintReport.warningCount > 0
                ? "bg-warn-bg text-warn"
                : "bg-success-bg text-success"
            }`}
          >
            {lintReport.blocksLiveGate
              ? `BLOCKED (${lintReport.errorCount} ERR)`
              : lintReport.warningCount > 0
              ? `${lintReport.warningCount} WARN`
              : "LINT CLEAN"}
          </span>
        </div>
      </div>

      {importError ? (
        <div className="flex items-center justify-between gap-2 border-b border-danger/30 bg-danger-bg px-3 py-2 text-[11px] text-danger">
          <span className="flex items-center gap-1.5">
            <ShieldAlert className="size-3.5 shrink-0" aria-hidden="true" />
            <span>{importError}</span>
          </span>
          <button
            type="button"
            onClick={() => setImportError(null)}
            aria-label="Dismiss import error"
            className="shrink-0 rounded p-0.5 text-danger/80 hover:text-danger"
          >
            <X className="size-3" />
          </button>
        </div>
      ) : null}

      {/* Synchronized Gutter + Syntax-Highlighted Code Viewport (flex-1 stretches to match right column) */}
      <div className="relative flex min-h-0 flex-1 overflow-hidden bg-bg">
        {/* Line Number Gutter */}
        <div
          ref={gutterRef}
          aria-hidden="true"
          className="w-11 shrink-0 select-none overflow-hidden border-r border-line bg-bg-soft/60 py-3 text-right text-[12px] leading-6 text-muted-soft"
        >
          {lines.map((_, i) => {
            const lineNum = i + 1;
            const sev = lineSeverityMap.get(lineNum);
            const isActive = cursor.line === lineNum;
            return (
              <div
                key={lineNum}
                className={`flex items-center justify-end gap-1 px-2 ${
                  sev === "ERROR"
                    ? "bg-danger-bg font-semibold text-danger"
                    : sev === "WARN"
                    ? "bg-warn-bg font-semibold text-warn"
                    : isActive
                    ? "bg-surface-2/70 font-medium text-fg"
                    : ""
                }`}
              >
                {sev ? (
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      sev === "ERROR" ? "bg-danger" : "bg-warn"
                    }`}
                  />
                ) : null}
                <span>{lineNum}</span>
              </div>
            );
          })}
        </div>

        {/* Overlaid Highlighted Layer + Editable Textarea (whitespace-pre prevents line-number drift) */}
        <div className="relative min-w-0 flex-1 overflow-hidden">
          <pre
            ref={preRef}
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 m-0 overflow-hidden whitespace-pre p-3 text-[12px] leading-6"
          >
            {highlightedLines.map((lineTokens, idx) => {
              const lineNum = idx + 1;
              const sev = lineSeverityMap.get(lineNum);
              const isActive = cursor.line === lineNum;
              return (
                <div
                  key={lineNum}
                  className={
                    sev === "ERROR"
                      ? "bg-danger-bg/60"
                      : sev === "WARN"
                      ? "bg-warn-bg/50"
                      : isActive
                      ? "bg-surface-2/35"
                      : ""
                  }
                >
                  {lineTokens.map((tok, tIdx) => (
                    <span key={tIdx} className={tok.className}>
                      {tok.text}
                    </span>
                  ))}
                </div>
              );
            })}
          </pre>

          <textarea
            ref={textareaRef}
            value={source}
            onChange={(e) => {
              onChange(e.target.value);
              updateCursor();
            }}
            onScroll={syncScroll}
            onClick={updateCursor}
            onKeyUp={updateCursor}
            onKeyDown={handleKeyDown}
            spellCheck={false}
            autoCapitalize="off"
            autoCorrect="off"
            wrap="off"
            aria-label="Pine Script Editor"
            className="absolute inset-0 h-full w-full resize-none overflow-auto whitespace-pre bg-transparent p-3 text-[12px] leading-6 text-transparent caret-fg selection:bg-accent/30 focus:outline-none"
          />
        </div>
      </div>

      {/* Compact Static Linter & IDE Status Bar — clicks open forensic modal */}
      <div className="border-t border-line bg-bg-soft/90">
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-[11px]">
          <button
            type="button"
            onClick={() => {
              playTabTick();
              setDiagnosticsOpen(true);
            }}
            className={`inline-flex min-h-6 cursor-pointer items-center gap-1.5 font-medium transition-opacity hover:opacity-85 ${
              lintReport.blocksLiveGate || compileErrors.length > 0
                ? "text-danger"
                : lintReport.warningCount > 0
                ? "text-warn"
                : "text-success"
            }`}
          >
            {totalIssues === 0 ? (
              <>
                <ShieldCheck className="size-3.5 shrink-0" />
                <span>Static Linter: 0 issues · Lookahead &amp; repainting clean</span>
              </>
            ) : (
              <>
                <ShieldAlert className="size-3.5 shrink-0" />
                <span>
                  Static Linter: {totalIssues} diagnostic{totalIssues === 1 ? "" : "s"}
                </span>
                <ExternalLink className="size-3 opacity-80" />
              </>
            )}
          </button>

          <div className="flex items-center gap-3 text-[10px] text-muted tabular-nums">
            <span>
              Ln {cursor.line}, Col {cursor.col}
            </span>
            <span>{lines.length} lines</span>
            <span>OpenPineScript</span>
          </div>
        </div>
      </div>

      {/* Static Linter Diagnostics Modal (portaled to body so it always centers cleanly on viewport) */}
      {typeof document !== "undefined" ? createPortal(
      <AnimatePresence>
        {diagnosticsOpen ? (
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="static-linter-modal-title"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={() => setDiagnosticsOpen(false)}
            className="fixed inset-0 z-[90] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 6 }}
              transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="flex max-h-[80vh] w-full max-w-xl flex-col overflow-hidden rounded-[16px] border border-line bg-surface shadow-[0_24px_60px_rgba(0,0,0,0.65)]"
            >
              <div className="flex items-center justify-between gap-3 border-b border-line bg-bg-soft px-5 py-3.5">
                <div className="flex items-center gap-2.5">
                  {totalIssues === 0 ? (
                    <span className="inline-flex size-8 items-center justify-center rounded-[10px] bg-success-bg text-success">
                      <ShieldCheck className="size-4" />
                    </span>
                  ) : (
                    <span
                      className={`inline-flex size-8 items-center justify-center rounded-[10px] ${
                        lintReport.blocksLiveGate || compileErrors.length > 0
                          ? "bg-danger-bg text-danger"
                          : "bg-warn-bg text-warn"
                      }`}
                    >
                      <ShieldAlert className="size-4" />
                    </span>
                  )}
                  <div>
                    <h3
                      id="static-linter-modal-title"
                      className="text-sm font-semibold text-fg"
                    >
                      Static Pine Forensic Audit
                    </h3>
                    <p className="text-[11px] text-muted">
                      {fileSlug} · {lintReport.errorCount} error
                      {lintReport.errorCount === 1 ? "" : "s"}, {lintReport.warningCount} warning
                      {lintReport.warningCount === 1 ? "" : "s"}
                      {compileErrors.length > 0
                        ? `, ${compileErrors.length} compile error${compileErrors.length === 1 ? "" : "s"}`
                        : ""}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setDiagnosticsOpen(false)}
                  aria-label="Close diagnostics modal"
                  className="inline-flex size-8 items-center justify-center rounded-[8px] border border-line bg-surface-2 text-muted transition-colors hover:text-fg"
                >
                  <X className="size-4" />
                </button>
              </div>

              <div className="flex-1 space-y-2.5 overflow-y-auto p-5">
                {totalIssues === 0 ? (
                  <div className="rounded-control border border-success/25 bg-success-bg/50 p-4 text-xs text-fg">
                    <div className="font-semibold text-success">
                      Zero lookahead, repainting, or unbounded-risk issues detected.
                    </div>
                    <p className="mt-1 text-muted">
                      This script clears Temper&apos;s static AST checks and is eligible for the 7-Point Preflight Gate.
                    </p>
                  </div>
                ) : (
                  <>
                    {lintReport.diagnostics.map((d, idx) => (
                      <div
                        key={`${d.ruleId}-${d.line}-${idx}`}
                        className={`rounded-control border p-3.5 text-xs ${
                          d.severity === "ERROR"
                            ? "border-danger/30 bg-danger-bg/50"
                            : "border-warn/30 bg-warn-bg/50"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`font-semibold ${
                              d.severity === "ERROR" ? "text-danger" : "text-warn"
                            }`}
                          >
                            [{d.severity}] {d.ruleId}
                          </span>
                          <span className="rounded bg-surface px-2 py-0.5 text-[10px] text-muted">
                            Ln {d.line}:{d.column}
                          </span>
                        </div>
                        <p className="mt-1.5 leading-relaxed text-fg">{d.message}</p>
                      </div>
                    ))}
                    {compileErrors.map((e, i) => (
                      <div
                        key={`ce-${i}`}
                        className="rounded-control border border-danger/30 bg-danger-bg/50 p-3.5 text-xs text-danger"
                      >
                        Compile Error {e.line ? `(Ln ${e.line})` : ""}: {e.message}
                      </div>
                    ))}
                  </>
                )}
              </div>

              <div className="flex items-center justify-between border-t border-line bg-bg-soft px-5 py-3 text-[11px] text-muted">
                <span>Press Esc or click outside to close</span>
                <button
                  type="button"
                  onClick={() => setDiagnosticsOpen(false)}
                  className="rounded-control bg-accent px-3.5 py-1.5 text-xs font-medium text-accent-ink transition-colors hover:bg-accent-hover"
                >
                  Done
                </button>
              </div>
            </motion.div>
          </motion.div>
        ) : null}
      </AnimatePresence>, document.body) : null}
    </div>
  );
}
