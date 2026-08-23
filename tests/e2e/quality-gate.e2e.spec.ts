import { readFileSync } from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";
import { test, expect } from "@playwright/test";

const pkg = JSON.parse(readFileSync(path.join(process.cwd(), "package.json"), "utf8"));

test.describe("US5 - quality gate", () => {
  test("package exposes one-command scripts per quickstart contract", () => {
    expect(pkg.scripts.test).toContain("vitest run");
    expect(pkg.scripts.test).toContain("playwright test");
    expect(pkg.scripts.lint).toContain("eslint");
    expect(pkg.scripts.build).toContain("vite build");
    expect(pkg.scripts.dev).toContain("electron");
  });

  test("typecheck passes across compiled surfaces (SC-006 reproducibility)", () => {
    execSync("npx tsc -p tsconfig.electron.json --noEmit", { stdio: "pipe" });
  }, 120000);
});
