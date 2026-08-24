import { test, expect } from "@playwright/test";
import type { ElectronApplication, Page } from "@playwright/test";
import { bootstrapAdmin, closeApp, launchApp, loginRpc, rpc } from "./helpers/app";

test.describe("US3 - dual-copy receipts after payment", () => {
  let page: Page;
  let electronApp: ElectronApplication;
  let dataDir: string;
  let token: string;

  test.beforeEach(async () => {
    const s = await launchApp();
    page = s.page;
    electronApp = s.electronApp;
    dataDir = s.dataDir;
    await bootstrapAdmin(page);
    await expect(page.locator(".shell")).toBeVisible({ timeout: 15000 });
    token = await loginRpc(page);
    const cat = await rpc<{ id: number }>(page, "menu.category.create", { name: "Food" }, token);
    await rpc(
      page,
      "menu.item.create",
      { categoryId: cat.id, name: "Biryani", priceCents: 135000 },
      token,
    );
    await rpc(
      page,
      "settings.updateRestaurantProfile",
      { name: "Delicious Restaurant", receiptFooter: "Shukriya! Visit again." },
      token,
    );
  });

  test.afterEach(async () => {
    await closeApp({ electronApp, page, dataDir });
  });

  async function payForOrder(tendered: string) {
    await page.getByRole("button", { name: "POS" }).first().click();
    await page.getByTestId("menu-refresh").click();
    await page.getByRole("button", { name: /Biryani\s*Rs\./ }).click();
    await expect(page.getByTestId("pos-total")).toHaveText("Rs. 1,350");
    await page.getByTestId("pay-cash").click();
    await page.getByTestId("cash-tendered").fill(tendered);
    await page.getByTestId("confirm-pay").click();
    await expect(page.getByTestId("receipt-modal")).toBeVisible({ timeout: 10000 });
  }

  test("preview shows cashier and customer copies in PKR with tendered/change", async () => {
    await payForOrder("1500");

    const paper = () => page.getByTestId("receipt-paper");
    await expect(paper().getByText("CASHIER COPY")).toBeVisible();
    await expect(paper().getByText("Delicious Restaurant")).toBeVisible();
    await expect(paper().getByText("Subtotal")).toBeVisible();
    await expect(paper().getByText("Rs. 1,350", { exact: true }).first()).toBeVisible();
    await expect(paper().getByText("TOTAL", { exact: true })).toBeVisible();
    await expect(paper().getByText("Tendered")).toBeVisible();
    await expect(paper().getByText("Rs. 1,500", { exact: true })).toHaveCount(1);
    await expect(paper().getByText("Change")).toBeVisible();
    await expect(paper().getByText("Rs. 150", { exact: true })).toBeVisible();

    await page.getByRole("button", { name: "Customer copy", exact: true }).click();
    await expect(paper().getByText("CUSTOMER COPY")).toBeVisible();

    const bodyText = await page.locator("[data-testid='receipt-modal']").innerText();
    expect(bodyText).not.toContain("$");
  }, 90000);

  test("close/skip returns to an empty POS without duplicate charges", async () => {
    await payForOrder("1500");
    await page.getByTestId("receipt-close").click();
    await expect(page.getByTestId("receipt-modal")).toBeHidden({ timeout: 5000 });
    await expect(page.getByTestId("cart-empty")).toBeVisible({ timeout: 5000 });

    const summary = await rpc<{ orderCount: number }>(page, "report.salesSummary", {}, token);
    expect(summary.orderCount).toBe(1);
    expect(summary.totalCents).toBe(135000);
  }, 90000);

  test("print bridge validates payloads before opening any window", async () => {
    await payForOrder("1500");
    const errMsg = await page.evaluate(async () => {
      try {
        await window.api.printReceipt({ copies: [] });
        return "no-error";
      } catch (e) {
        return e instanceof Error ? e.message : String(e);
      }
    });
    expect(errMsg).toMatch(/copies array is required/i);
  }, 90000);
});
