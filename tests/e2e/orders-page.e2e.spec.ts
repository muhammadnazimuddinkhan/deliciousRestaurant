import { test, expect } from "@playwright/test";
import type { ElectronApplication, Page } from "@playwright/test";
import { bootstrapAdmin, closeApp, launchApp, loginRpc, rpc, signIn, signOut } from "./helpers/app";

test.describe("US1 - orders queue replaces kitchen", () => {
  let page: Page;
  let electronApp: ElectronApplication;
  let dataDir: string;
  let adminToken: string;
  let cashierToken: string;

  test.beforeEach(async () => {
    const s = await launchApp();
    page = s.page;
    electronApp = s.electronApp;
    dataDir = s.dataDir;
    await bootstrapAdmin(page);
    await expect(page.locator(".shell")).toBeVisible({ timeout: 15000 });
    adminToken = await loginRpc(page);
    for (const u of [
      { username: "kitchen1", password: "passw0rd-xyz", role: "KITCHEN" },
      { username: "cashier1", password: "passw0rd-xyz", role: "CASHIER" },
    ]) {
      const r = await page.evaluate(async ({ t, p }) => window.api.invoke("user.create", p, t), {
        t: adminToken,
        p: u,
      });
      if (!r.ok) throw new Error(r.userMessage ?? "user.create failed");
    }
    cashierToken = await loginRpc(page, "cashier1", "passw0rd-xyz");
  });

  test.afterEach(async () => {
    await closeApp({ electronApp, page, dataDir });
  });

  async function seedMenuItem(name: string, priceCents: number) {
    const catId = (
      await rpc<{ id: number }>(page, "menu.category.create", { name: `Cat ${name}` }, adminToken)
    ).id;
    return (
      await rpc<{ id: number }>(
        page,
        "menu.item.create",
        { categoryId: catId, name, priceCents },
        adminToken,
      )
    ).id;
  }

  async function navLabels(): Promise<string[]> {
    return page.evaluate(() =>
      [...document.querySelectorAll(".app-nav-item")].map((b) => b.textContent?.trim() ?? ""),
    );
  }

  test("kitchen is gone; orders page lists every status with live summary", async () => {
    const biryaniId = await seedMenuItem("Biryani", 45000);
    const drinkId = await seedMenuItem("Cold Drink", 12000);

    const draft = await rpc<{ id: number }>(page, "order.create", {}, cashierToken);

    const confirmed = await rpc<{ id: number }>(page, "order.create", {}, cashierToken);
    await rpc(
      page,
      "order.addItem",
      { orderId: confirmed.id, menuItemId: biryaniId, quantity: 2 },
      cashierToken,
    );
    await page.evaluate(
      async ({ t, id }) => window.api.invoke("order.confirm", { orderId: id }, t),
      { t: cashierToken, id: confirmed.id },
    );

    const paid = await rpc<{ id: number }>(page, "order.create", {}, cashierToken);
    await rpc(
      page,
      "order.addItem",
      { orderId: paid.id, menuItemId: drinkId, quantity: 1 },
      cashierToken,
    );
    const payRes = await page.evaluate(
      async ({ t, id, amount }) =>
        window.api.invoke(
          "payment.pay",
          { orderId: id, tenders: [{ method: "CASH", amountCents: amount }] },
          t,
        ),
      { t: cashierToken, id: paid.id, amount: 12000 },
    );
    if (!payRes.ok) throw new Error(payRes.userMessage ?? "pay failed");

    const cancelled = await rpc<{ id: number }>(page, "order.create", {}, cashierToken);
    await rpc(
      page,
      "order.addItem",
      { orderId: cancelled.id, menuItemId: drinkId, quantity: 1 },
      cashierToken,
    );
    await rpc(page, "order.cancel", { orderId: cancelled.id }, cashierToken);

    // Kitchen-role user lands on Orders with no Kitchen anywhere.
    await signOut(page);
    await signIn(page, "kitchen1", "passw0rd-xyz");
    await expect(page.locator(".shell")).toBeVisible({ timeout: 15000 });
    expect(await navLabels()).toEqual(["Orders"]);
    await expect(page.getByTestId("orders-screen")).toBeVisible();

    const summary = page.getByTestId("orders-summary");
    await expect(summary.getByTestId("summary-total")).toHaveText("4", { timeout: 10000 });
    await expect(summary.getByTestId("summary-pending")).toHaveText("1");
    await expect(summary.getByTestId("summary-preparing")).toHaveText("1");
    await expect(summary.getByTestId("summary-completed")).toHaveText("1");
    await expect(summary.getByTestId("summary-cancelled")).toHaveText("1");

    for (const id of [draft.id, confirmed.id, paid.id, cancelled.id]) {
      await expect(page.getByTestId(`order-card-${id}`)).toBeVisible();
    }
    const cardText = await page.getByTestId(`order-card-${confirmed.id}`).innerText();
    expect(cardText).toContain("#".concat(String(confirmed.id)));
    expect(cardText).toContain("Biryani");
    expect(cardText).toContain("×2");
    expect(cardText).toContain("CONFIRMED");

    const bodyText = await page.locator("[data-testid='orders-screen']").innerText();
    expect(bodyText).not.toContain("$");
    expect(bodyText.toLowerCase()).not.toContain("kitchen");
  }, 180000);

  test("queue updates automatically when an order status changes elsewhere", async () => {
    const itemId = await seedMenuItem("Roll", 30000);
    const order = await rpc<{ id: number }>(page, "order.create", {}, cashierToken);
    await rpc(
      page,
      "order.addItem",
      { orderId: order.id, menuItemId: itemId, quantity: 1 },
      cashierToken,
    );

    await page.getByRole("button", { name: "Orders" }).click();
    await expect(page.getByTestId(`order-card-${order.id}`)).toBeVisible({ timeout: 10000 });
    const summary = page.getByTestId("orders-summary");
    await expect(summary.getByTestId("summary-pending")).toHaveText("1", { timeout: 10000 });

    await page.evaluate(
      async ({ t, id }) => window.api.invoke("order.confirm", { orderId: id }, t),
      { t: cashierToken, id: order.id },
    );

    await expect(summary.getByTestId("summary-preparing")).toHaveText("1", { timeout: 5000 });
    await expect(summary.getByTestId("summary-pending")).toHaveText("0", { timeout: 5000 });
    await expect(page.getByTestId(`order-card-${order.id}`).getByText("CONFIRMED")).toBeVisible({
      timeout: 5000,
    });
  }, 120000);

  test("preparing orders advance through the kitchen lifecycle on the orders page", async () => {
    const itemId = await seedMenuItem("Karahi", 90000);
    const order = await rpc<{ id: number }>(page, "order.create", {}, cashierToken);
    await rpc(
      page,
      "order.addItem",
      { orderId: order.id, menuItemId: itemId, quantity: 1 },
      cashierToken,
    );
    await page.evaluate(
      async ({ t, id }) => window.api.invoke("order.confirm", { orderId: id }, t),
      { t: cashierToken, id: order.id },
    );

    await signOut(page);
    await signIn(page, "kitchen1", "passw0rd-xyz");
    const card = page.getByTestId(`order-card-${order.id}`);
    await expect(card).toBeVisible({ timeout: 10000 });

    for (const step of ["Mark Preparing", "Mark Ready", "Mark Served", "Mark Completed"]) {
      await card.getByRole("button", { name: step }).click();
      await expect(card.getByRole("button", { name: step })).toBeHidden({ timeout: 10000 });
    }
    await expect(card.getByText("COMPLETED", { exact: true })).toBeVisible({ timeout: 10000 });
    const summary = page.getByTestId("orders-summary");
    await expect(summary.getByTestId("summary-completed")).toHaveText("1", { timeout: 10000 });
    await expect(summary.getByTestId("summary-preparing")).toHaveText("0");
  }, 120000);
});

test.describe("US2 - orders search", () => {
  let page: Page;
  let electronApp: ElectronApplication;
  let dataDir: string;
  let adminToken: string;
  let cashierToken: string;

  test.beforeEach(async () => {
    const s = await launchApp();
    page = s.page;
    electronApp = s.electronApp;
    dataDir = s.dataDir;
    await bootstrapAdmin(page);
    await expect(page.locator(".shell")).toBeVisible({ timeout: 15000 });
    adminToken = await loginRpc(page);
    const created = await page.evaluate(
      async ({ t, p }) => window.api.invoke("user.create", p, t),
      {
        t: adminToken,
        p: { username: "cashier1", password: "passw0rd-xyz", role: "CASHIER" },
      },
    );
    if (!created.ok) throw new Error(created.userMessage ?? "user.create failed");
    cashierToken = await loginRpc(page, "cashier1", "passw0rd-xyz");
  });

  test.afterEach(async () => {
    await closeApp({ electronApp, page, dataDir });
  });

  async function seedMenuItem(name: string, priceCents: number) {
    const catId = (
      await rpc<{ id: number }>(page, "menu.category.create", { name: `Cat ${name}` }, adminToken)
    ).id;
    return (
      await rpc<{ id: number }>(
        page,
        "menu.item.create",
        { categoryId: catId, name, priceCents },
        adminToken,
      )
    ).id;
  }

  test("search filters by order number, customer and table instantly", async () => {
    const drinkId = await seedMenuItem("Cola", 12000);

    const plain = await rpc<{ id: number }>(page, "order.create", {}, cashierToken);
    const named = await rpc<{ id: number }>(page, "order.create", {}, cashierToken);
    await rpc(
      page,
      "order.addItem",
      { orderId: named.id, menuItemId: drinkId, quantity: 1 },
      cashierToken,
    );
    await rpc(
      page,
      "order.setCustomerInfo",
      { orderId: named.id, customerName: "Ali Khan", tableLabel: "T4" },
      cashierToken,
    );

    await page.getByRole("button", { name: "Orders" }).click();
    await expect(page.getByTestId(`order-card-${plain.id}`)).toBeVisible({ timeout: 10000 });
    await expect(page.getByTestId(`order-card-${named.id}`)).toBeVisible();

    const search = page.getByTestId("orders-search");

    // By order number (with # prefix).
    await search.fill(`#${named.id}`);
    await expect(page.getByTestId(`order-card-${named.id}`)).toBeVisible();
    await expect(page.getByTestId(`order-card-${plain.id}`)).toHaveCount(0);

    // Clear restores everything.
    await search.fill("");
    await expect(page.getByTestId(`order-card-${plain.id}`)).toBeVisible();
    await expect(page.getByTestId(`order-card-${named.id}`)).toBeVisible();

    // By partial, case-insensitive customer name.
    await search.fill("ali k");
    await expect(page.getByTestId(`order-card-${named.id}`)).toBeVisible();
    await expect(page.getByTestId(`order-card-${plain.id}`)).toHaveCount(0);

    // By table label.
    await search.fill("t4");
    await expect(page.getByTestId(`order-card-${named.id}`)).toBeVisible();
    await expect(page.getByTestId(`order-card-${plain.id}`)).toHaveCount(0);
  }, 120000);

  test("no-match query shows a dedicated empty state; clearing recovers", async () => {
    const itemId = await seedMenuItem("Soup", 25000);
    const order = await rpc<{ id: number }>(page, "order.create", {}, cashierToken);
    await rpc(
      page,
      "order.addItem",
      { orderId: order.id, menuItemId: itemId, quantity: 1 },
      cashierToken,
    );

    await page.getByRole("button", { name: "Orders" }).click();
    await expect(page.getByTestId(`order-card-${order.id}`)).toBeVisible({ timeout: 10000 });

    const search = page.getByTestId("orders-search");
    await search.fill("zzz-does-not-exist");
    await expect(page.getByText("No orders match")).toBeVisible({ timeout: 10000 });
    await expect(page.getByTestId(`order-card-${order.id}`)).toHaveCount(0);

    await search.fill("");
    await expect(page.getByTestId(`order-card-${order.id}`)).toBeVisible({ timeout: 10000 });
  }, 120000);
});
test.describe("US3 - order details", () => {
  let page: Page;
  let electronApp: ElectronApplication;
  let dataDir: string;
  let adminToken: string;

  test.beforeEach(async () => {
    const s = await launchApp();
    page = s.page;
    electronApp = s.electronApp;
    dataDir = s.dataDir;
    await bootstrapAdmin(page);
    await expect(page.locator(".shell")).toBeVisible({ timeout: 15000 });
    adminToken = await loginRpc(page);
  });

  test.afterEach(async () => {
    await closeApp({ electronApp, page, dataDir });
  });

  test("detail view shows every field with PKR formatting and payment rows", async () => {
    const catId = (
      await rpc<{ id: number }>(page, "menu.category.create", { name: "Mains" }, adminToken)
    ).id;
    const itemId = (
      await rpc<{ id: number }>(
        page,
        "menu.item.create",
        { categoryId: catId, name: "Korma", priceCents: 50000 },
        adminToken,
      )
    ).id;
    const order = await rpc<{ id: number }>(page, "order.create", {}, adminToken);
    await rpc(
      page,
      "order.addItem",
      { orderId: order.id, menuItemId: itemId, quantity: 2 },
      adminToken,
    );
    await rpc(
      page,
      "order.setDiscountTax",
      { orderId: order.id, discountCents: 10000, discountReason: "Staff meal", taxRateBps: 1000 },
      adminToken,
    );
    // subtotal 100000, discount 10000, tax 10% of 90000 = 9000, total 99000
    const payRes = await page.evaluate(
      async ({ t, id, amount }) =>
        window.api.invoke(
          "payment.pay",
          {
            orderId: id,
            tenders: [{ method: "CASH", amountCents: amount, tenderedCents: amount }],
          },
          t,
        ),
      { t: adminToken, id: order.id, amount: 99000 },
    );
    if (!payRes.ok) throw new Error(payRes.userMessage ?? "pay failed");

    await page.getByRole("button", { name: "Orders" }).click();
    const card = page.getByTestId(`order-card-${order.id}`);
    await expect(card).toBeVisible({ timeout: 10000 });
    await card.click();

    const modal = page.getByTestId("order-detail");
    await expect(modal).toBeVisible();
    await expect(modal.getByTestId("detail-items")).toContainText("Korma");
    await expect(modal.getByTestId("detail-items")).toContainText("Rs. 500");
    await expect(modal.getByTestId("detail-items")).toContainText("2");
    await expect(modal.getByTestId("detail-subtotal")).toContainText("Rs. 1,000");
    await expect(modal.getByTestId("detail-discount")).toContainText("Staff meal");
    await expect(modal.getByTestId("detail-discount")).toContainText("Rs. -100");
    await expect(modal.getByTestId("detail-tax")).toContainText("Rs. 90");
    await expect(modal.getByTestId("detail-total")).toContainText("Rs. 990");

    const payments = modal.getByTestId("detail-payments");
    await expect(payments).toContainText("CASH");
    await expect(payments).toContainText("PAID");
    await expect(payments).toContainText("tendered Rs. 990");

    await expect(modal.getByText("PAID").first()).toBeVisible();

    // Escape closes the modal.
    await page.keyboard.press("Escape");
    await expect(modal).toBeHidden({ timeout: 5000 });
  }, 120000);

  test("cancelled orders keep original contents in details", async () => {
    const catId = (
      await rpc<{ id: number }>(page, "menu.category.create", { name: "US5" }, adminToken)
    ).id;
    const itemId = (
      await rpc<{ id: number }>(
        page,
        "menu.item.create",
        { categoryId: catId, name: "Roll", priceCents: 30000 },
        adminToken,
      )
    ).id;
    const order = await rpc<{ id: number }>(page, "order.create", {}, adminToken);
    await rpc(
      page,
      "order.addItem",
      { orderId: order.id, menuItemId: itemId, quantity: 3 },
      adminToken,
    );
    await rpc(page, "order.cancel", { orderId: order.id }, adminToken);

    await page.getByRole("button", { name: "Orders" }).click();
    const card = page.getByTestId(`order-card-${order.id}`);
    await expect(card).toBeVisible({ timeout: 10000 });
    await expect(card.getByText("CANCELLED")).toBeVisible();

    await card.click();
    const modal = page.getByTestId("order-detail");
    await expect(modal).toBeVisible();
    await expect(modal.getByTestId("detail-items")).toContainText("Roll");
    await expect(modal.getByTestId("detail-items")).toContainText("3");
    await expect(modal.getByTestId("detail-total")).toContainText("Rs. 900");
    // Nothing to edit on a cancelled ticket.
    await expect(modal.getByRole("button", { name: /Save|Cancel order/ })).toHaveCount(0);
  }, 120000);
});
test.describe("US4 - edit in-progress order from POS", () => {
  let page: Page;
  let electronApp: ElectronApplication;
  let dataDir: string;
  let adminToken: string;

  test.beforeEach(async () => {
    const s = await launchApp();
    page = s.page;
    electronApp = s.electronApp;
    dataDir = s.dataDir;
    await bootstrapAdmin(page);
    await expect(page.locator(".shell")).toBeVisible({ timeout: 15000 });
    adminToken = await loginRpc(page);
  });

  test.afterEach(async () => {
    await closeApp({ electronApp, page, dataDir });
  });

  test("edits a confirmed order in place: remove one biryani, add another cold drink", async () => {
    const catId = (
      await rpc<{ id: number }>(page, "menu.category.create", { name: "US4 Mains" }, adminToken)
    ).id;
    const biryaniId = (
      await rpc<{ id: number }>(
        page,
        "menu.item.create",
        { categoryId: catId, name: "Biryani", priceCents: 45000 },
        adminToken,
      )
    ).id;
    const drinkCatId = (
      await rpc<{ id: number }>(page, "menu.category.create", { name: "US4 Drinks" }, adminToken)
    ).id;
    const drinkId = (
      await rpc<{ id: number }>(
        page,
        "menu.item.create",
        { categoryId: drinkCatId, name: "Cold Drink", priceCents: 12000 },
        adminToken,
      )
    ).id;

    // Customer orders 2 Biryanis (as two single-unit lines, matching how the
    // POS cart adds them) + 1 Cold Drink; cashier confirms it.
    const order = await rpc<{ id: number }>(page, "order.create", {}, adminToken);
    await rpc(
      page,
      "order.addItem",
      { orderId: order.id, menuItemId: biryaniId, quantity: 1 },
      adminToken,
    );
    await rpc(
      page,
      "order.addItem",
      { orderId: order.id, menuItemId: biryaniId, quantity: 1 },
      adminToken,
    );
    await rpc(
      page,
      "order.addItem",
      { orderId: order.id, menuItemId: drinkId, quantity: 1 },
      adminToken,
    );
    await page.evaluate(
      async ({ t, id }) => window.api.invoke("order.confirm", { orderId: id }, t),
      { t: adminToken, id: order.id },
    );

    // Later: POS → Orders → pick the confirmed order.
    await page.getByRole("button", { name: "POS" }).click();
    await expect(page.getByTestId("pos-screen")).toBeVisible({ timeout: 10000 });
    await page.getByTestId("pos-orders").click();
    const picker = page.getByTestId("order-picker");
    await expect(picker).toBeVisible({ timeout: 10000 });
    await picker.getByTestId(`picker-row-${order.id}`).click();

    // Editable orders load into the sale screen itself — no detail dialog.
    await expect(page.getByTestId("order-picker")).toBeHidden();
    await expect(page.getByTestId("editing-banner")).toContainText(`Editing order #${order.id}`, {
      timeout: 10000,
    });
    await expect(page.getByTestId("order-detail")).toHaveCount(0);
    await expect(page.getByTestId("pos-total")).toContainText("Rs. 1,020"); // 2×450 + 120

    // Remove one Biryani via the cart quantity stepper (2 -> 1).
    await page.getByRole("button", { name: "Decrease Biryani" }).click();
    await expect(page.getByTestId("pos-total")).toContainText("Rs. 570");

    // Add another Cold Drink straight from the menu grid.
    await page.locator(".item-card", { hasText: "Cold Drink" }).click();
    await expect(page.getByTestId("pos-total")).toContainText("Rs. 690");

    // Verify the SAME order was updated — no duplicates.
    const listed = await rpc<{ orders: { id: number; totalCents: number }[] }>(
      page,
      "order.listDay",
      {},
      adminToken,
    );
    const sameOrder = listed.orders.filter((o) => o.id === order.id);
    expect(sameOrder).toHaveLength(1);
    expect(sameOrder[0]!.totalCents).toBe(69000); // Rs. 690 in integer cents

    // Reopen from picker: contents persisted in the cart.
    await page.getByTestId("pos-orders").click();
    await picker.getByTestId(`picker-row-${order.id}`).click();
    await expect(page.getByTestId("editing-banner")).toContainText(`Editing order #${order.id}`, {
      timeout: 10000,
    });
    await expect(page.getByTestId(`cart-qty-Cold Drink`)).toHaveText("2");
  }, 180000);
});
test.describe("US5 - cancel without deleting", () => {
  let page: Page;
  let electronApp: ElectronApplication;
  let dataDir: string;
  let adminToken: string;

  test.beforeEach(async () => {
    const s = await launchApp();
    page = s.page;
    electronApp = s.electronApp;
    dataDir = s.dataDir;
    await bootstrapAdmin(page);
    await expect(page.locator(".shell")).toBeVisible({ timeout: 15000 });
    adminToken = await loginRpc(page);
  });

  test.afterEach(async () => {
    await closeApp({ electronApp, page, dataDir });
  });

  test("card-level cancel keeps the order visible with original contents", async () => {
    const catId = (
      await rpc<{ id: number }>(page, "menu.category.create", { name: "US5b" }, adminToken)
    ).id;
    const itemId = (
      await rpc<{ id: number }>(
        page,
        "menu.item.create",
        { categoryId: catId, name: "Pakora", priceCents: 20000 },
        adminToken,
      )
    ).id;
    const order = await rpc<{ id: number }>(page, "order.create", {}, adminToken);
    await rpc(
      page,
      "order.addItem",
      { orderId: order.id, menuItemId: itemId, quantity: 2 },
      adminToken,
    );

    await page.getByRole("button", { name: "Orders" }).click();
    const card = page.getByTestId(`order-card-${order.id}`);
    await expect(card).toBeVisible({ timeout: 10000 });

    await card.getByTestId(`order-cancel-${order.id}`).click();
    await expect(page.getByRole("dialog").getByText(/Cancel order #/i)).toBeVisible();
    await page.getByRole("button", { name: "Cancel order" }).last().click();

    // Still listed with cancelled status.
    await expect(page.getByTestId(`order-card-${order.id}`)).toBeVisible({ timeout: 10000 });
    await expect(card.getByText("CANCELLED")).toBeVisible();

    // Original contents preserved in details.
    await card.click();
    const modal = page.getByTestId("order-detail");
    await expect(modal).toBeVisible();
    await expect(modal.getByTestId("detail-items")).toContainText("Pakora");
    await expect(modal.getByTestId("detail-total")).toContainText("Rs. 400");
  }, 120000);
});
test.describe("US6 - completed orders are read-only", () => {
  let page: Page;
  let electronApp: ElectronApplication;
  let dataDir: string;
  let adminToken: string;

  test.beforeEach(async () => {
    const s = await launchApp();
    page = s.page;
    electronApp = s.electronApp;
    dataDir = s.dataDir;
    await bootstrapAdmin(page);
    await expect(page.locator(".shell")).toBeVisible({ timeout: 15000 });
    adminToken = await loginRpc(page);
  });

  test.afterEach(async () => {
    await closeApp({ electronApp, page, dataDir });
  });

  test("paid order opens without editors; server rejects mutation attempts", async () => {
    const catId = (
      await rpc<{ id: number }>(page, "menu.category.create", { name: "US6" }, adminToken)
    ).id;
    const itemId = (
      await rpc<{ id: number }>(
        page,
        "menu.item.create",
        { categoryId: catId, name: "Kebab Platter", priceCents: 75000 },
        adminToken,
      )
    ).id;
    const order = await rpc<{ id: number }>(page, "order.create", {}, adminToken);
    await rpc(
      page,
      "order.addItem",
      { orderId: order.id, menuItemId: itemId, quantity: 1 },
      adminToken,
    );
    const payRes = await page.evaluate(
      async ({ t, id, amount }) =>
        window.api.invoke(
          "payment.pay",
          { orderId: id, tenders: [{ method: "CARD", amountCents: amount }] },
          t,
        ),
      { t: adminToken, id: order.id, amount: 75000 },
    );
    if (!payRes.ok) throw new Error(payRes.userMessage ?? "pay failed");

    await page.getByRole("button", { name: "Orders" }).click();
    const card = page.getByTestId(`order-card-${order.id}`);
    await expect(card).toBeVisible({ timeout: 10000 });

    // No cancel affordance on a finalized ticket.
    await expect(card.getByTestId(`order-cancel-${order.id}`)).toHaveCount(0);

    await card.click();
    const modal = page.getByTestId("order-detail");
    await expect(modal).toBeVisible();
    await expect(modal.getByTestId("readonly-note")).toContainText("read-only");
    await expect(modal.getByTestId("detail-editor")).toHaveCount(0);

    // Server-side rejection surfaced gracefully.
    await page.keyboard.press("Escape");
    const attempt = await page.evaluate(
      async ({ t, id }) => {
        const line = (await window.api.invoke("order.get", { orderId: id }, t)).result
          .orderItems[0];
        return window.api.invoke(
          "order.setQuantity",
          { orderId: id, orderItemId: line.id, quantity: 3 },
          t,
        );
      },
      { t: adminToken, id: order.id },
    );
    expect(attempt.ok).toBe(false);
    await card.click();
    await expect(page.getByTestId(`order-card-${order.id}`)).toBeVisible({ timeout: 10000 });
  }, 120000);
});
