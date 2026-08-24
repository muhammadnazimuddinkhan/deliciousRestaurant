#!/usr/bin/env node
// SC-001 evidence: scans renderer user-facing strings for foreign currency references.
const fs = require("fs");
const path = require("path");

const ROOT = path.join(process.cwd(), "src", "renderer");
const EXTS = new Set([".tsx", ".ts", ".css"]);
const SKIP_DIRS = new Set(["node_modules"]);
const PATTERNS = [
  { name: "dollar sign in JSX/text", re: /(?<![`"'\w$])\$(?!\{|[a-zA-Z_])/ },
  { name: "USD", re: /\bUSD\b/ },
  { name: "EUR", re: /\bEUR\b/ },
  { name: "GBP", re: /\bGBP\b/ },
];

let hits = [];
(function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (!SKIP_DIRS.has(entry.name)) walk(path.join(dir, entry.name));
      continue;
    }
    if (!EXTS.has(path.extname(entry.name))) continue;
    const file = path.join(dir, entry.name);
    const lines = fs.readFileSync(file, "utf8").split("\n");
    lines.forEach((line, i) => {
      if (/\bformatPkr|parseRupeesToCents|Rs\./.test(line) && line.includes("$")) return;
      for (const p of PATTERNS) {
        if (p.re.test(line)) hits.push(`${file}:${i + 1} [${p.name}] ${line.trim().slice(0, 110)}`);
      }
    });
  }
})(ROOT);

if (hits.length > 0) {
  console.error(`FOREIGN CURRENCY REFERENCES FOUND (${hits.length}):`);
  for (const h of hits) console.error("  " + h);
  process.exit(1);
}
console.log("OK: no foreign currency references in src/renderer.");
