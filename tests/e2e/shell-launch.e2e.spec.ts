import { test, expect, _electron, type ElectronApplication, type Page } from "@playwright/test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

test.describe("US1 - shell launch", () => {
  let electronApp: ElectronApplication;
  let page: Page;
  let dataDir: string;

  test.beforeEach(async () => {
    dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "delicious-e2e-"));
    electronApp = await _electron.launch({
      args: [path.join(process.cwd(), "dist-electron", "electron", "main.js")],
      env: { ...process.env, APP_DATA_DIR: dataDir, NODE_ENV: "production" },
    });
    page = await electronApp.firstWindow();
    await page.waitForLoadState("domcontentloaded");
  });

  test.afterEach(async () => {
    await electronApp.close().catch(() => undefined);
    fs.rmSync(dataDir, { recursive: true, force: true });
  });

  test("first-run setup gate then shell renders with operational status", async () => {
    await expect(page.locator(".login-card h1")).toHaveText("Delicious Restaurant");
    await page.locator('input[autocomplete="username"]').fill("admin");
    await page.locator('input[autocomplete="current-password"]').fill("admin-pass-123");
    await page.getByRole("button", { name: /Create administrator/ }).click();
    await expect(page.locator(".shell-nav")).toBeVisible({ timeout: 15000 });
    await page.getByRole("button", { name: "System" }).click();
    await expect(page.getByTestId("health-ok")).toBeVisible({ timeout: 10000 });
  }, 60000);

  test("window resizes and close terminates cleanly", async () => {
    const proc = electronApp.process();
    const bounds = await electronApp.evaluate(({ BrowserWindow }) => {
      const win = BrowserWindow.getAllWindows()[0];
      win.setSize(900, 700);
      return win.getBounds();
    });
    expect(bounds.width).toBe(900);

    await electronApp.close();
    await Promise.race([
      new Promise((resolve) => {
        if (proc.exitCode !== null || proc.killed) return resolve(null);
        proc.once("exit", resolve);
      }),
      new Promise((resolve) => setTimeout(resolve, 5000)),
    ]);
    expect(proc.exitCode !== null || proc.killed).toBe(true);
  }, 60000);
});
