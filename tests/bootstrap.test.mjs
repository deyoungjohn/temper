import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();

test("package.json exposes required Cloud-Mode quality gate scripts", () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
  for (const script of ["clean", "build", "typecheck", "test"]) {
    assert.equal(typeof pkg.scripts?.[script], "string", `missing script: ${script}`);
  }
});

test(".env.example keeps MARKET_DATA_API_KEY strictly server-side with no leaked values", () => {
  const envExample = fs.readFileSync(path.join(root, ".env.example"), "utf8");
  assert.match(
    envExample,
    /^MARKET_DATA_API_KEY=\s*$/m,
    "MARKET_DATA_API_KEY must be an empty placeholder"
  );
  assert.doesNotMatch(
    envExample,
    /NEXT_PUBLIC_MARKET_DATA/,
    "Market data API key must never be exposed via NEXT_PUBLIC_"
  );
});
