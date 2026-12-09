import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();

// Build patterns dynamically so this test file itself never embeds literal banned words
const BANNED_PATTERNS = [
  new RegExp(["long", "\\s*-?", "tail"].join(""), "i"),
  new RegExp(["coin", "gecko"].join(""), "i"),
  new RegExp(["gecko", "terminal"].join(""), "i"),
  new RegExp(["super", "team"].join(""), "i"),
  new RegExp(["hack", "athon"].join(""), "i"),
  new RegExp(["build", "athon"].join(""), "i"),
  new RegExp(["\\bboun", "ty\\b"].join(""), "i"),
  new RegExp(["\\bpri", "ze\\b"].join(""), "i"),
  new RegExp(["\\bjudg", "(?:e|es|ing)\\b"].join(""), "i"),
  new RegExp(["\\bsub", "mission(?:s)?\\b"].join(""), "i"),
  new RegExp(["disqualif", "ication"].join(""), "i"),
  new RegExp(["cg_pro", "_api_key"].join(""), "i"),
  new RegExp(["x-cg-", "pro"].join(""), "i"),
];

const SKIP_DIRS = new Set([".git", "node_modules", ".next", "dist", "build"]);

function walkFiles(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (SKIP_DIRS.has(entry.name)) continue;
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...walkFiles(fullPath));
    } else if (entry.isFile()) {
      out.push(fullPath);
    }
  }
  return out;
}

test("repository paths and contents contain zero exposing keywords", () => {
  const files = walkFiles(root);
  const violations = [];

  for (const filePath of files) {
    const rel = path.relative(root, filePath);
    for (const pattern of BANNED_PATTERNS) {
      if (pattern.test(rel)) {
        violations.push(`${rel} (path matches ${pattern})`);
      }
    }

    const content = fs.readFileSync(filePath, "utf8");
    const lines = content.split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      for (const pattern of BANNED_PATTERNS) {
        if (pattern.test(line)) {
          violations.push(`${rel}:${i + 1} (matches ${pattern})`);
        }
      }
    }
  }

  assert.deepEqual(
    violations,
    [],
    `Found exposing keyword(s):\n${violations.join("\n")}`
  );
});
