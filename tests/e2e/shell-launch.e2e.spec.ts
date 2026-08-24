import { test, expect, _electron, type ElectronApplication, type Page } from "@playwright/test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

test.describe("US4 - role-based navigation", () => {
  let electronApp: ElectronApplication;
  let page: Page;
  let dataDir: string;
  let token: string;

  test.beforeEach(async () => {
    dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "delicious-e2e-"));
    electronApp = await _electron.launch({
      args: [path.join(process.cwd(), "dist-electron", "electron", "main.js")],
      env: { ...process.env, APP_DATA_DIR: dataDir, NODE_ENV: "production" },
    });
    page = await electronApp.firstWindow();
    await page.waitForLoadState("domcontentloaded");
    await page.locator(".login-card h1").waitFor();
    await page.locator('input[autocomplete="username"]').fill("admin");
    await page.locator('input[autocomplete="current-password"]').fill("admin-pass-123");
    await page.getByRole("button", { name: /Create administrator/ }).click();
    await expect(page.locator(".shell")).toBeVisible({ timeout: 15000 });
    const loginRes = (await page.evaluate(async () => {
      const r = await window.api.invoke("auth.login", {
        username: "admin",
        password: "admin-pass-123",
      });
      if (!r.ok) throw new Error(r.userMessage ?? "login failed");
      return r.result as { token: string };
    })) as unknown as { token: string };
    token = loginRes.token;
  });

  test.afterEach(async () => {
    await electronApp.close().catch(() => undefined);
    fs.rmSync(dataDir, { recursive: true, force: true });
  });

  async function visibleNav(): Promise<string[]> {
    return page.evaluate(() =>
      [...document.querySelectorAll(".app-nav-item")].map((b) => b.textContent?.trim() ?? ""),
    );
  }

  test("ADMIN sees all modules including System and Users", async () => {
    const nav = await visibleNav();
    expect(nav).toEqual([
      "Dashboard",
      "POS",
      "Kitchen",
      "Menu",
      "Inventory",
      "Cash Drawer",
      "Reports",
      "Users",
      "System",
    ]);
  }, 60000);

  test("CASHIER sees POS and Cash Drawer only, KITCHEN sees Kitchen only", async () => {
    for (const [username, expected] of [
      ["cashier1", ["POS", "Cash Drawer"]],
      ["kitchen1", ["Kitchen"]],
      ["inv1", ["Inventory"]],
      [
        "manager1",
        ["Dashboard", "POS", "Kitchen", "Menu", "Inventory", "Cash Drawer", "Reports", "System"],
      ],
    ] as const) {
      await page.evaluate(
        async ({ t }) =>
          window.api.invoke(
            "user.create",
            { username: t[0], password: "passw0rd-xyz", role: t[1] },
            t[2],
          ),
        {
          t: [
            username,
            username === "cashier1"
              ? "CASHIER"
              : username === "kitchen1"
                ? "KITCHEN"
                : username === "inv1"
                  ? "INVENTORY"
                  : "MANAGER",
            token,
          ] as const,
        },
      );
    }

    await page.getByRole("button", { name: /Sign out/ }).click();
    await page.locator('input[autocomplete="username"]').fill("cashier1");
    await page.locator('input[autocomplete="current-password"]').fill("passw0rd-xyz");
    await page.getByRole("button", { name: /Sign in/ }).click();
    await expect(page.locator(".shell")).toBeVisible({ timeout: 15000 });
    expect(await visibleNav()).toEqual(["POS", "Cash Drawer"]);

    await page.getByRole("button", { name: /Sign out/ }).click();
    await page.locator('input[autocomplete="username"]').fill("kitchen1");
    await page.locator('input[autocomplete="current-password"]').fill("passw0rd-xyz");
    await page.getByRole("button", { name: /Sign in/ }).click();
    await expect(page.locator(".shell")).toBeVisible({ timeout: 15000 });
    expect(await visibleNav()).toEqual(["Kitchen"]);
  }, 90000);
});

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
