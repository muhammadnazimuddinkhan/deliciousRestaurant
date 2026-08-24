import { test, expect } from "@playwright/test";
import { bootstrapAdmin, closeApp, launchApp, loginRpc, rpc, signIn } from "./helpers/app";
import type { Page } from "@playwright/test";

test.describe("US1 - PKR point of sale", () => {
  let page: Page;
  let electronApp: import("@playwright/test").ElectronApplication;
  let dataDir: string;
  let token: string;

  test.beforeEach(async () => {
    const s = await launchApp();
    page = s.page;
    electronApp = s.electronApp;
    dataDir = s.dataDir;
    await expect(page.locator(".login-card h1")).toHaveText("Delicious Restaurant");
    await bootstrapAdmin(page);
    await expect(page.locator(".shell")).toBeVisible({ timeout: 15000 });
    token = await loginRpc(page);
    const catA = await rpc<{ id: number }>(
      page,
      "menu.category.create",
      { name: "Starters" },
      token,
    );
    const catB = await rpc<{ id: number }>(page, "menu.category.create", { name: "Drinks" }, token);
    await rpc(
      page,
      "menu.item.create",
      { categoryId: catA.id, name: "Samosa", priceCents: 15000 },
      token,
    );
    await rpc(
      page,
      "menu.item.create",
      { categoryId: catA.id, name: "Biryani", priceCents: 45000 },
      token,
    );
    await rpc(
      page,
      "menu.item.create",
      { categoryId: catA.id, name: "Off Menu Item", priceCents: 999, isAvailable: false },
      token,
    );
    await rpc(
      page,
      "menu.item.create",
      { categoryId: catB.id, name: "Tea", priceCents: 10000 },
      token,
    );
  });

  test.afterEach(async () => {
    await closeApp({ electronApp, page, dataDir });
  });

  async function goToPos() {
    await page.getByRole("button", { name: "POS" }).first().click();
    await expect(page.getByTestId("pos-screen")).toBeVisible({ timeout: 10000 });
  }

  test("browse, search, cart steppers, totals and clear all render PKR", async () => {
    await goToPos();
    await page.getByTestId("menu-refresh").click();

    await expect(page.getByRole("button", { name: /Samosa\s*Rs\. 150/ })).toBeVisible();
    await expect(page.getByRole("button", { name: /Off Menu Item/ })).toBeDisabled();

    await page.getByTestId("pos-search").fill("biryani");
    await expect(page.getByRole("button", { name: /Biryani\s*Rs\. 450/ })).toBeVisible();
    await expect(page.getByRole("button", { name: /Samosa\s*Rs\./ })).toHaveCount(0);
    await page.getByTestId("pos-search").fill("");

    await page.getByRole("button", { name: "Drinks", exact: true }).click();
    await expect(page.getByRole("button", { name: /Tea\s*Rs\. 100/ })).toBeVisible();
    await expect(page.getByRole("button", { name: /Samosa\s*Rs\./ })).toHaveCount(0);
    await page.getByRole("button", { name: "All", exact: true }).click();

    await page.getByRole("button", { name: /Samosa\s*Rs\./ }).click();
    await expect(page.getByTestId("cart-line")).toContainText("Samosa");
    await expect(page.getByTestId("pos-total")).toHaveText("Rs. 150");

    await page.getByTestId("qty-inc-Samosa").click();
    await expect(page.getByTestId("cart-qty-Samosa")).toHaveText("2");
    await expect(page.getByTestId("pos-total")).toHaveText("Rs. 300");
    await page.getByTestId("qty-dec-Samosa").click();
    await expect(page.getByTestId("cart-qty-Samosa")).toHaveText("1");

    await expect(page.getByTestId("subtotal")).toHaveText("Rs. 150");
    await expect(page.getByTestId("tax-row")).toContainText("0.00%");
    await expect(page.getByTestId("tax-value")).toHaveText("Rs. 0");

    await page.getByTestId("clear-order").click();
    await expect(page.getByText("Discard this order?")).toBeVisible();
    await page.getByRole("button", { name: "Discard order" }).click();
    await expect(page.getByTestId("cart-empty")).toBeVisible();

    await page.getByRole("button", { name: /Samosa\s*Rs\./ }).click();
    await page.getByRole("button", { name: /Biryani\s*Rs\./ }).click();
    await expect(page.getByTestId("subtotal")).toHaveText("Rs. 600");

    await page.getByTestId("discount-input").fill("50");
    await page.getByTestId("apply-discount").click();
    await expect(page.getByTestId("discount-value")).toHaveText("Rs. -50");
    await expect(page.getByTestId("pos-total")).toHaveText("Rs. 550");

    const bodyText = await page.locator("[data-testid='pos-screen']").innerText();
    expect(bodyText).not.toContain("$");
  }, 90000);
});

test.describe("US2 - checkout with change", () => {
  let page: Page;
  let electronApp: import("@playwright/test").ElectronApplication;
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
    const cat = await rpc<{ id: number }>(
      page,
      "menu.category.create",
      { name: "Starters" },
      token,
    );
    await rpc(
      page,
      "menu.item.create",
      { categoryId: cat.id, name: "Samosa", priceCents: 15000 },
      token,
    );
    await rpc(
      page,
      "menu.item.create",
      { categoryId: cat.id, name: "Biryani", priceCents: 45000 },
      token,
    );
    await rpc(
      page,
      "menu.item.create",
      { categoryId: cat.id, name: "Tea", priceCents: 10000 },
      token,
    );
  });

  test.afterEach(async () => {
    await closeApp({ electronApp, page, dataDir });
  });

  async function startSaleWithSamosaAndBiryani() {
    await page.getByRole("button", { name: "POS" }).first().click();
    await page.getByTestId("menu-refresh").click();
    await page.getByRole("button", { name: /Samosa\s*Rs\./ }).click();
    await page.getByRole("button", { name: /Biryani\s*Rs\./ }).click();
    await expect(page.getByTestId("pos-total")).toHaveText("Rs. 600");
  }

  test("cash tendered shows live change then completes sale", async () => {
    await startSaleWithSamosaAndBiryani();

    await page.getByTestId("pay-cash").click();
    await expect(page.getByTestId("checkout-total")).toHaveText("Rs. 600");

    await page.getByTestId("cash-tendered").fill("700");
    await expect(page.getByTestId("change-due")).toContainText("Rs. 100");

    await page.getByTestId("confirm-pay").click();
    await expect(page.getByTestId("pos-notice")).toContainText("Change due Rs. 100.", {
      timeout: 10000,
    });
    await expect(page.getByTestId("cart-empty")).toBeVisible({ timeout: 10000 });

    const text = await page.locator("[data-testid='pos-screen']").innerText();
    expect(text).not.toContain("$");
  }, 90000);

  test("card path skips tendered and change fields", async () => {
    await startSaleWithSamosaAndBiryani();

    await page.getByTestId("pay-card").click();
    await expect(page.getByTestId("checkout-total")).toHaveText("Rs. 600");
    await expect(page.getByTestId("cash-tendered")).toHaveCount(0);
    await expect(page.getByTestId("change-due")).toHaveCount(0);

    await page.getByTestId("confirm-pay").click();
    await expect(page.getByTestId("pos-notice")).toContainText("Card payment recorded.", {
      timeout: 10000,
    });
    await expect(page.getByTestId("cart-empty")).toBeVisible({ timeout: 10000 });
  }, 90000);
});
