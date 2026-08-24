import { _electron, type ElectronApplication, type Page } from "@playwright/test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export interface AppSession {
  electronApp: ElectronApplication;
  page: Page;
  dataDir: string;
}

export async function launchApp(): Promise<AppSession> {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "delicious-e2e-"));
  const electronApp = await _electron.launch({
    args: [path.join(process.cwd(), "dist-electron", "electron", "main.js")],
    env: { ...process.env, APP_DATA_DIR: dataDir, NODE_ENV: "production" },
  });
  const page = await electronApp.firstWindow();
  await page.waitForLoadState("domcontentloaded");
  return { electronApp, page, dataDir };
}

export async function closeApp(session: AppSession): Promise<void> {
  await session.electronApp.close().catch(() => undefined);
  fs.rmSync(session.dataDir, { recursive: true, force: true });
}

export async function bootstrapAdmin(
  page: Page,
  creds = { username: "admin", password: "admin-pass-123" },
) {
  await page.locator('input[autocomplete="username"]').fill(creds.username);
  await page.locator('input[autocomplete="current-password"]').fill(creds.password);
  await page.getByRole("button", { name: /Create administrator/ }).click();
}

export async function signIn(page: Page, username: string, password: string) {
  await page.locator('input[autocomplete="username"]').fill(username);
  await page.locator('input[autocomplete="current-password"]').fill(password);
  await page.getByRole("button", { name: /Sign in/ }).click();
}

export async function signOut(page: Page) {
  await page.getByRole("button", { name: /Sign out/ }).click();
  await page.locator(".login-card").waitFor({ state: "visible", timeout: 10000 });
}

export async function rpc<T>(
  page: Page,
  name: string,
  payload?: Record<string, unknown>,
  token?: string,
): Promise<T> {
  return page.evaluate(
    async ({ n, p, t }) => {
      const res = await window.api.invoke(n, p, t);
      if (!res.ok) throw new Error(res.userMessage ?? `rpc ${n} failed`);
      return res.result as never;
    },
    { n: name, p: payload, t: token },
  ) as Promise<T>;
}

export async function loginRpc(
  page: Page,
  username = "admin",
  password = "admin-pass-123",
): Promise<string> {
  const res = await page.evaluate(
    async ({ u, p }) => {
      const r = await window.api.invoke("auth.login", { username: u, password: p });
      if (!r.ok || !r.result) throw new Error(r.userMessage ?? "login failed");
      return r.result as { token: string };
    },
    { u: username, p: password },
  );
  return res.token;
}
