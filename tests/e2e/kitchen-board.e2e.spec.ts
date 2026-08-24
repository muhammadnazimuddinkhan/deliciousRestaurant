import { test, expect } from "@playwright/test";
import type { ElectronApplication, Page } from "@playwright/test";
import { bootstrapAdmin, closeApp, launchApp, loginRpc, rpc, signIn, signOut } from "./helpers/app";

test.describe("US6 - kitchen ticket flow", () => {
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
  });

  test.afterEach(async () => {
    await closeApp({ electronApp, page, dataDir });
  });

  async function createConfirmedOrderWithNotes() {
    const cat = await rpc<{ id: number }>(
      page,
      "menu.category.create",
      { name: "Grill" },
      adminToken,
    );
    const item = await rpc<{ id: number }>(
      page,
      "menu.item.create",
      { categoryId: cat.id, name: "Kebab", priceCents: 65000 },
      adminToken,
    );
    const cashierToken = await loginRpc(page, "cashier1", "passw0rd-xyz");
    const order = await rpc<{ id: number; totalCents: number }>(
      page,
      "order.create",
      {},
      cashierToken,
    );
    await rpc(
      page,
      "order.addItem",
      { orderId: order.id, menuItemId: item.id, quantity: 2 },
      cashierToken,
    );
    await rpc(page, "order.setDiscountTax", { orderId: order.id, taxRateBps: 0 }, adminToken);
    await rpc(page, "order.confirm", {}, cashierToken).catch(async () => {
      // confirm requires orderId — retry with explicit payload shape
      return page.evaluate(
        async ({ t, id }) => window.api.invoke("order.confirm", { orderId: id }, t),
        { t: cashierToken, id: order.id },
      );
    });
  }

  test("ticket appears as New, shows items and advances through stages", async () => {
    const catId = (
      await rpc<{ id: number }>(page, "menu.category.create", { name: "Grill2" }, adminToken)
    ).id;
    const itemId = (
      await rpc<{ id: number }>(
        page,
        "menu.item.create",
        { categoryId: catId, name: "Tikka", priceCents: 50000 },
        adminToken,
      )
    ).id;
    const cashierToken = await loginRpc(page, "cashier1", "passw0rd-xyz");
    const order = await rpc<{ id: number }>(page, "order.create", {}, cashierToken);
    await rpc(
      page,
      "order.addItem",
      { orderId: order.id, menuItemId: itemId, quantity: 3 },
      cashierToken,
    );
    const confirmed = await page.evaluate(
      async ({ t, id }) => window.api.invoke("order.confirm", { orderId: id }, t),
      { t: cashierToken, id: order.id },
    );
    if (!confirmed.ok) throw new Error(confirmed.userMessage ?? "confirm failed");

    await signOut(page);
    await signIn(page, "kitchen1", "passw0rd-xyz");
    await expect(page.locator(".shell")).toBeVisible({ timeout: 15000 });

    await page.getByRole("button", { name: "Kitchen" }).click();
    const ticket = page.getByTestId(`ticket-${order.id}`);
    await expect(ticket).toBeVisible({ timeout: 10000 });

    const boardText = await ticket.innerText();
    expect(boardText).toContain("#".concat(String(order.id)));
    expect(boardText).toContain("New");
    expect(boardText).toContain("Tikka");
    expect(boardText).toContain("×3");
    expect(boardText).toMatch(/\d+m|just now/);

    const advanceLabels = ["Preparing", "Ready"];
    for (const label of advanceLabels) {
      await ticket.getByRole("button", { name: `Mark ${label}` }).click();
      await expect(ticket.getByText(label === "Preparing" ? "Preparing" : "Ready")).toBeVisible({
        timeout: 10000,
      });
    }

    // READY -> SERVED: board still shows the ticket, now labelled Completed
    await ticket.getByRole("button", { name: "Mark Completed" }).click();
    await expect(ticket.getByText("Completed")).toBeVisible({ timeout: 10000 });

    // SERVED -> COMPLETED: ticket leaves the board
    await ticket.getByRole("button", { name: "Mark Completed" }).click();
    await expect(ticket).toBeHidden({ timeout: 10000 });
    await expect(page.getByText("No orders in the queue.")).toBeVisible({ timeout: 10000 });

    const bodyText = await page.locator("[data-testid='kitchen-screen']").innerText();
    expect(bodyText).not.toContain("$");
  }, 120000);
});
