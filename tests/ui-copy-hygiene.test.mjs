import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const WEB_SRC = path.join(ROOT, "apps", "web", "src");

// Technical documentation/syntax files where API routes or code keywords are intentionally documented
const CODE_TERM_SKIP_FILES = new Set([
  path.join(WEB_SRC, "components", "marketing", "docs-tabs.tsx"),
  path.join(WEB_SRC, "components", "PineCodeEditor.tsx"),
]);

function walkTsxFiles(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === "api" || entry.name === "node_modules" || entry.name === ".next") continue;
      walkTsxFiles(full, out);
    } else if (entry.name.endsWith(".tsx")) {
      out.push(full);
    }
  }
  return out;
}

function stripCommentsAndImports(src) {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^\s*import\s+.*$/gm, "")
    .replace(/^\s*\/\/.*$/gm, "");
}

/**
 * Extract user-visible string literals & JSX text candidates from TSX source.
 * Checks both JSX text content and string literals used in UI state / error messages.
 */
test("UI copy hygiene: zero internal code constants, snake_case vars, or raw API paths in UI text", () => {
  const forbiddenPatterns = [
    { name: "GATE_PASS code token", regex: /\bGATE_PASS\b|GATE_\{/ },
    { name: "Deprecated dial.to link", regex: /dial\.to/i },
    { name: "Internal firewall/lint enum", regex: /\b(BASIS_SPREAD_BREACH|KILL_SWITCH_TRIGGERED|NOTIONAL_CAP_EXCEEDED|LIQUIDITY_FLOOR_BREACH|MINT_NOT_ALLOWLISTED|MISSING_GATE_PASS|EXPIRED_GATE_PASS|SCRIPT_HASH_MISMATCH|FIREWALL_BLOCK|LOOKAHEAD_BIAS|REPAINTING_SECURITY|INTRABAR_MISMATCH|UNBOUNDED_RISK)\b/ },
    { name: "Raw snake_case backend variable", regex: /\b(script_sha256|pool_address|thresholds_fingerprint|basis_bps|verify_and_record_execution|execute_guarded_swap|init_policy|revoke_policy)\b/ },
    { name: "Raw HTTP API endpoint in UI copy", regex: /\b(GET|POST|PUT|PATCH|DELETE)\s+\/api\// },
  ];

  const violations = [];
  const files = [...walkTsxFiles(WEB_SRC), path.join(WEB_SRC, "lib", "learn-more-topics.ts")].filter((f) => fs.existsSync(f));

  for (const file of files) {
    if (CODE_TERM_SKIP_FILES.has(file)) continue;
    const content = stripCommentsAndImports(fs.readFileSync(file, "utf8"));
    const lines = content.split("\n");
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      // Ignore pure JSON template string payloads inside alert_message code snippets
      if (line.includes("alert_message") || line.includes("JSON.stringify")) continue;
      for (const { name, regex } of forbiddenPatterns) {
        if (regex.test(line)) {
          violations.push(`${path.relative(ROOT, file)}:${i + 1} [${name}]: ${line.trim().slice(0, 120)}`);
        }
      }
    }
  }

  assert.equal(
    violations.length,
    0,
    `Found code identifiers / raw API strings leaking into UI:\n${violations.join("\n")}`
  );
});

test("UI error handling hygiene: never render raw Error.message, String(err), or raw API responses to users", () => {
  const rawErrorPatterns = [
    { name: "raw err.message in UI", regex: /\b(err|error)\s+instanceof\s+Error\s*\?\s*(err|error)\.message/ },
    { name: "raw String(err) in UI", regex: /\bString\(\s*(err|error)\s*\)/ },
    { name: "raw JSON.stringify(err) in UI", regex: /\bJSON\.stringify\(\s*(err|error)\s*\)/ },
  ];

  const violations = [];
  const files = walkTsxFiles(WEB_SRC);

  for (const file of files) {
    const content = stripCommentsAndImports(fs.readFileSync(file, "utf8"));
    const lines = content.split("\n");
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      for (const { name, regex } of rawErrorPatterns) {
        if (regex.test(line)) {
          violations.push(`${path.relative(ROOT, file)}:${i + 1} [${name}]: ${line.trim().slice(0, 120)}`);
        }
      }
    }
  }

  assert.equal(
    violations.length,
    0,
    `Found unsanitized error rendering in UI components:\n${violations.join("\n")}`
  );
});

test("Typography invariant: zero font-mono classes anywhere in apps/web/src", () => {
  const violations = [];
  const files = walkTsxFiles(WEB_SRC);

  for (const file of files) {
    const content = fs.readFileSync(file, "utf8");
    const lines = content.split("\n");
    for (let i = 0; i < lines.length; i++) {
      if (/\bfont-mono\b/.test(lines[i])) {
        violations.push(`${path.relative(ROOT, file)}:${i + 1}: ${lines[i].trim().slice(0, 120)}`);
      }
    }
  }

  assert.equal(
    violations.length,
    0,
    `Found monospace class font-mono in UI:\n${violations.join("\n")}`
  );
});
