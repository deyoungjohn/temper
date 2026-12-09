import type { LintDiagnostic, LintReport } from "./types.js";

interface LineInfo {
  lineNumber: number; // 1-based
  raw: string;
  code: string; // comments stripped
  startOffset: number;
}

function stripCommentsPreservingOffsets(source: string): {
  stripped: string;
  lines: LineInfo[];
} {
  const rawLines = source.split(/\r?\n/);
  const lines: LineInfo[] = [];
  const strippedLines: string[] = [];
  let offset = 0;

  for (let i = 0; i < rawLines.length; i++) {
    const raw = rawLines[i] ?? "";
    let inSingle = false;
    let inDouble = false;
    let commentStart = -1;

    for (let j = 0; j < raw.length; j++) {
      const ch = raw[j];
      const prev = j > 0 ? raw[j - 1] : "";
      if (ch === "'" && !inDouble && prev !== "\\") {
        inSingle = !inSingle;
      } else if (ch === '"' && !inSingle && prev !== "\\") {
        inDouble = !inDouble;
      } else if (ch === "/" && raw[j + 1] === "/" && !inSingle && !inDouble) {
        commentStart = j;
        break;
      }
    }

    const code = commentStart >= 0 ? raw.slice(0, commentStart) : raw;
    lines.push({
      lineNumber: i + 1,
      raw,
      code,
      startOffset: offset,
    });
    strippedLines.push(code);
    offset += code.length + 1;
  }

  return {
    stripped: strippedLines.join("\n"),
    lines,
  };
}

function offsetToLineCol(lines: LineInfo[], targetOffset: number): {
  line: number;
  column: number;
  snippet: string;
} {
  for (let i = lines.length - 1; i >= 0; i--) {
    const info = lines[i];
    if (info && targetOffset >= info.startOffset) {
      return {
        line: info.lineNumber,
        column: targetOffset - info.startOffset + 1,
        snippet: info.raw.trim(),
      };
    }
  }
  const first = lines[0];
  return {
    line: 1,
    column: 1,
    snippet: first ? first.raw.trim() : "",
  };
}

function extractBalancedCall(text: string, openParenIdx: number): {
  argsText: string;
  closeParenIdx: number;
} {
  let depth = 0;
  let inSingle = false;
  let inDouble = false;

  for (let i = openParenIdx; i < text.length; i++) {
    const ch = text[i];
    const prev = i > 0 ? text[i - 1] : "";
    if (ch === "'" && !inDouble && prev !== "\\") {
      inSingle = !inSingle;
    } else if (ch === '"' && !inSingle && prev !== "\\") {
      inDouble = !inDouble;
    } else if (!inSingle && !inDouble) {
      if (ch === "(") depth++;
      else if (ch === ")") {
        depth--;
        if (depth === 0) {
          return {
            argsText: text.slice(openParenIdx + 1, i),
            closeParenIdx: i,
          };
        }
      }
    }
  }

  return {
    argsText: text.slice(openParenIdx + 1),
    closeParenIdx: text.length - 1,
  };
}

export function lintPineScript(source: string): LintReport {
  const { stripped, lines } = stripCommentsPreservingOffsets(source);
  const diagnostics: LintDiagnostic[] = [];

  // 1. LOOKAHEAD_BIAS (ERROR) & REPAINTING_SECURITY (WARN)
  const securityRegex = /\b(?:request\.)?security\s*\(/g;
  let match: RegExpExecArray | null;
  const hasIsConfirmed = /\bbarstate\.isconfirmed\b/.test(stripped);

  while ((match = securityRegex.exec(stripped)) !== null) {
    const callOffset = match.index;
    const openParenIdx = stripped.indexOf("(", callOffset);
    if (openParenIdx < 0) continue;

    const { argsText, closeParenIdx } = extractBalancedCall(stripped, openParenIdx);
    const loc = offsetToLineCol(lines, callOffset);

    if (/\bbarmerge\.lookahead_on\b/.test(argsText)) {
      diagnostics.push({
        ruleId: "LOOKAHEAD_BIAS",
        severity: "ERROR",
        line: loc.line,
        column: loc.column,
        message:
          "barmerge.lookahead_on inside request.security() leaks future bar closes into historical backtests and blocks the Pre-Flight Gate.",
        suggestion:
          "Use barmerge.lookahead_off and shift the series with [1] (e.g., request.security(syminfo.tickerid, 'D', close[1], lookahead=barmerge.lookahead_off)).",
        snippet: loc.snippet,
      });
    } else {
      const trailingSlice = stripped.slice(closeParenIdx + 1, closeParenIdx + 16);
      const hasPostCallOffset = /^\s*\[\s*\d+\s*\]/.test(trailingSlice);
      const hasArgOffset = /\[\s*[1-9]\d*\s*\]/.test(argsText);
      const hasLookaheadOff = /\bbarmerge\.lookahead_off\b/.test(argsText);

      if (!hasPostCallOffset && !hasArgOffset && !hasIsConfirmed) {
        diagnostics.push({
          ruleId: "REPAINTING_SECURITY",
          severity: "WARN",
          line: loc.line,
          column: loc.column,
          message:
            "request.security() without a historical [1] offset or barstate.isconfirmed guard can repaint on live intrabar ticks.",
          suggestion: hasLookaheadOff
            ? "Add a [1] offset to the requested expression or wrap execution in if barstate.isconfirmed."
            : "Add [1] offset (e.g., close[1]) with lookahead=barmerge.lookahead_off or guard with barstate.isconfirmed.",
          snippet: loc.snippet,
        });
      }
    }
  }

  // 2. INTRABAR_MISMATCH (WARN)
  const intrabarRegex = /\bcalc_on_every_tick\s*=\s*true\b/g;
  while ((match = intrabarRegex.exec(stripped)) !== null) {
    const loc = offsetToLineCol(lines, match.index);
    diagnostics.push({
      ruleId: "INTRABAR_MISMATCH",
      severity: "WARN",
      line: loc.line,
      column: loc.column,
      message:
        "calc_on_every_tick=true behaves differently on historical OHLCV bars vs. live Market Data WebSocket ticks.",
      suggestion:
        "Set calc_on_every_tick=false (or omit it) so live execution evaluates deterministically on closed bars.",
      snippet: loc.snippet,
    });
  }

  // 3. UNBOUNDED_RISK (WARN)
  const entryRegex = /\bstrategy\.entry\s*\(/g;
  const firstEntry = entryRegex.exec(stripped);
  if (firstEntry) {
    const hasStopExit =
      /\bstrategy\.exit\s*\([^)]*\b(?:stop|loss)\s*=/.test(stripped) ||
      /\bstrategy\.close(?:_all)?\s*\(/.test(stripped);

    if (!hasStopExit) {
      const loc = offsetToLineCol(lines, firstEntry.index);
      diagnostics.push({
        ruleId: "UNBOUNDED_RISK",
        severity: "WARN",
        line: loc.line,
        column: loc.column,
        message:
          "strategy.entry() has no corresponding strategy.exit(..., stop=...) or strategy.close() exit rule.",
        suggestion:
          "Add strategy.exit('Stop', from_entry='...', stop=...) or an explicit strategy.close() condition.",
        snippet: loc.snippet,
      });
    }
  }

  diagnostics.sort((a, b) => a.line - b.line || a.column - b.column);

  const errorCount = diagnostics.filter((d) => d.severity === "ERROR").length;
  const warningCount = diagnostics.filter((d) => d.severity === "WARN").length;

  return {
    diagnostics,
    errorCount,
    warningCount,
    blocksLiveGate: errorCount > 0,
  };
}
