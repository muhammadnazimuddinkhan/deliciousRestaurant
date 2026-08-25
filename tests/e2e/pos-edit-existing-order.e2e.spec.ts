import { test, expect } from "@playwright/test";
import type { ElectronApplication, Page } from "@playwright/test";
import { bootstrapAdmin, closeApp, launchApp, loginRpc, rpc } from "./helpers/app";

test.describe("005 US1 - open existing order in current sale screen", () => {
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

  async function seedMenu(): Promise<{ biryaniId: number; drinkId: number }> {
    const catId = (
      await rpc<{ id: number }>(page, "menu.category.create", { name: "005 Mains" }, adminToken)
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
      await rpc<{ id: number }>(page, "menu.category.create", { name: "005 Drinks" }, adminToken)
    ).id;
    const drinkId = (
      await rpc<{ id: number }>(
        page,
        "menu.item.create",
        { categoryId: drinkCatId, name: "Cold Drink", priceCents: 12000 },
        adminToken,
      )
    ).id;
    return { biryaniId, drinkId };
  }

  async function seedConfirmedOrder(biryaniId: number, drinkId: number): Promise<number> {
    const order = await rpc<{ id: number }>(page, "order.create", {}, adminToken);
    await rpc(
      page,
      "order.addItem",
      { orderId: order.id, menuItemId: biryaniId, quantity: 2 },
      adminToken,
    );
    await rpc(
      page,
      "order.addItem",
      { orderId: order.id, menuItemId: drinkId, quantity: 1 },
      adminToken,
    );
    await rpc(
      page,
      "order.setCustomerInfo",
      { orderId: order.id, customerName: "Ali Khan", tableLabel: "T4" },
      adminToken,
    );
    await rpc(page, "order.confirm", { orderId: order.id }, adminToken);
    return order.id;
  }

  test("Open/Edit loads the order into the POS cart without opening a dialog", async () => {
    const { biryaniId, drinkId } = await seedMenu();
    const orderId = await seedConfirmedOrder(biryaniId, drinkId);

    await page.getByRole("button", { name: "Orders" }).click();
    const card = page.getByTestId(`order-card-${orderId}`);
    await expect(card).toBeVisible({ timeout: 10000 });
    await page.getByTestId("orders-search").fill(`#${orderId}`);
    await expect(card).toBeVisible();

    // Act: explicit Open/Edit on the editable order.
    await card.getByTestId(`order-edit-${orderId}`).click();

    // The sale screen is the edit surface — no detail dialog anywhere.
    await expect(page.getByTestId("pos-screen")).toBeVisible({ timeout: 10000 });
    await expect(page.getByTestId("order-detail")).toHaveCount(0);

    // Edit mode is unmistakable.
    const banner = page.getByTestId("editing-banner");
    await expect(banner).toContainText(`Editing order #${orderId}`);

    // The cart mirrors the stored order exactly.
    await expect(page.getByTestId(`cart-qty-Biryani`)).toHaveText("2");
    await expect(page.getByTestId(`cart-qty-Cold Drink`)).toHaveText("1");
    await expect(page.getByTestId("subtotal")).toContainText("Rs. 1,020");
    await expect(page.getByTestId("pos-total")).toContainText("Rs. 1,020");

    // Details prefill from the stored order.
    await expect(page.getByTestId("customer-name-input")).toHaveValue("Ali Khan");
    await expect(page.getByTestId("table-label-input")).toHaveValue("T4");
  }, 180000);

  test("modify items and details then Done — the same order updates, no duplicates", async () => {
    const { biryaniId, drinkId } = await seedMenu();
    const orderId = await seedConfirmedOrder(biryaniId, drinkId);
    const before = await rpc<{ orders: { id: number }[] }>(page, "order.listDay", {}, adminToken);

    // Open for editing.
    await page.getByRole("button", { name: "Orders" }).click();
    const card = page.getByTestId(`order-card-${orderId}`);
    await expect(card).toBeVisible({ timeout: 10000 });
    await card.getByTestId(`order-edit-${orderId}`).click();
    await expect(page.getByTestId("editing-banner")).toBeVisible({ timeout: 10000 });

    // Add one more Cold Drink from the menu grid (qty steppers too).
    await page.locator(".item-card", { hasText: "Cold Drink" }).click();
    await expect(page.getByTestId("pos-total")).toContainText("Rs. 1,140"); // 2×450 + 2×120

    // Update the table label.
    await page.getByTestId("table-label-input").fill("T7");
    await page.getByTestId("save-details").click();

    // Done ends the session; data was persisted to the same order in place.
    await page.getByTestId("done-editing").click();
    await expect(page.getByText("New sale")).toBeVisible({ timeout: 10000 });
    await expect(page.getByTestId("editing-banner")).toHaveCount(0);

    // Orders reflects the update immediately; order count unchanged.
    const after = await rpc<{ orders: { id: number }[] }>(page, "order.listDay", {}, adminToken);
    expect(after.orders).toHaveLength(before.orders.length);
    const sameOrder = await rpc<{
      id: number;
      totalCents: number;
      tableLabel: string | null;
      status: string;
    }>(page, "order.get", { orderId }, adminToken);
    expect(sameOrder.id).toBe(orderId);
    expect(sameOrder.totalCents).toBe(114000);
    expect(sameOrder.tableLabel).toBe("T7");
    expect(sameOrder.status).toBe("CONFIRMED");

    // Searching finds it with fresh data. (Sidebar nav — POS toolbar has its
    // own "Orders" picker button.)
    await page.locator(".app-nav-item", { hasText: "Orders" }).click();
    await page.getByTestId("orders-search").fill(`#${orderId}`);
    const updatedCard = page.getByTestId(`order-card-${orderId}`);
    await expect(updatedCard).toBeVisible({ timeout: 10000 });
    await expect(updatedCard).toContainText("T7");
    await expect(updatedCard).toContainText("Rs. 1,140");
  }, 180000);

  test("Discard changes restores the stored order and returns to a clean sale screen", async () => {
    const { biryaniId, drinkId } = await seedMenu();
    const orderId = await seedConfirmedOrder(biryaniId, drinkId);

    // Open for editing and make several persisted changes.
    await page.getByRole("button", { name: "Orders" }).click();
    const card = page.getByTestId(`order-card-${orderId}`);
    await expect(card).toBeVisible({ timeout: 10000 });
    await card.getByTestId(`order-edit-${orderId}`).click();
    await expect(page.getByTestId("editing-banner")).toBeVisible({ timeout: 10000 });

    await page.locator(".item-card", { hasText: "Cold Drink" }).click(); // +120
    await expect(page.getByTestId("pos-total")).toContainText("Rs. 1,140");
    await page.getByTestId("table-label-input").fill("T9");
    await page.getByTestId("save-details").click();

    // Discard → confirmation prompt → stored order restored.
    await page.getByTestId("discard-changes").click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText(`Restore order #${orderId}`);
    await dialog.getByRole("button", { name: "Discard changes" }).click();

    // Clean New Sale state.
    await expect(page.getByText("New sale")).toBeVisible({ timeout: 10000 });
    await expect(page.getByTestId("editing-banner")).toHaveCount(0);

    // Stored order is byte-identical to pre-edit state.
    const restored = await rpc<{
      totalCents: number;
      tableLabel: string | null;
      orderItems: { menuItemId: number; quantity: number }[];
    }>(page, "order.get", { orderId }, adminToken);
    expect(restored.totalCents).toBe(102000);
    expect(restored.tableLabel).toBe("T4");
    expect(restored.orderItems.reduce((s, li) => s + li.quantity, 0)).toBe(3); // 2 biryani + 1 drink

    // And the UI agrees.
    await page.locator(".app-nav-item", { hasText: "Orders" }).click();
    await page.getByTestId("orders-search").fill(`#${orderId}`);
    await expect(page.getByTestId(`order-card-${orderId}`)).toContainText("T4", {
      timeout: 10000,
    });
  }, 180000);

  test("navigating away with unsaved edits asks before discarding", async () => {
    const { biryaniId, drinkId } = await seedMenu();
    const orderId = await seedConfirmedOrder(biryaniId, drinkId);

    await page.getByRole("button", { name: "Orders" }).click();
    const card = page.getByTestId(`order-card-${orderId}`);
    await expect(card).toBeVisible({ timeout: 10000 });
    await card.getByTestId(`order-edit-${orderId}`).click();
    await expect(page.getByTestId("editing-banner")).toBeVisible({ timeout: 10000 });

    // Make an unsaved change (no save-details press needed for qty drift).
    await page.locator(".item-card", { hasText: "Cold Drink" }).click();
    await expect(page.getByTestId("pos-total")).toContainText("Rs. 1,140");

    // Declining keeps the session intact.
    await page.locator(".app-nav-item", { hasText: "Dashboard" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: "Cancel" }).click();
    await expect(page.getByTestId("editing-banner")).toBeVisible();

    // Confirming drops the local edits and navigates.
    await page.locator(".app-nav-item", { hasText: "Dashboard" }).click();
    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: "Discard & continue" }).click();
    await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible({
      timeout: 10000,
    });

    // Stored order untouched by the abandoned edit.
    const restored = await rpc<{ totalCents: number }>(page, "order.get", { orderId }, adminToken);
    expect(restored.totalCents).toBe(102000);
  }, 180000);

  test("Cancel order asks first, then flips only that order's status", async () => {
    const { biryaniId, drinkId } = await seedMenu();
    const orderId = await seedConfirmedOrder(biryaniId, drinkId);
    const before = await rpc<{ orders: { id: number }[] }>(page, "order.listDay", {}, adminToken);

    await page.getByRole("button", { name: "Orders" }).click();
    const card = page.getByTestId(`order-card-${orderId}`);
    await expect(card).toBeVisible({ timeout: 10000 });
    await card.getByTestId(`order-edit-${orderId}`).click();
    await expect(page.getByTestId("editing-banner")).toBeVisible({ timeout: 10000 });

    // Decline first: nothing changes.
    await page.getByTestId("edit-cancel-order").click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText(`Cancel order #${orderId}`);
    await dialog.getByRole("button", { name: "Keep editing" }).click();
    await expect(page.getByTestId("editing-banner")).toBeVisible();

    // Accept: status-only cancellation of the SAME order.
    await page.getByTestId("edit-cancel-order").click();
    await dialog.getByRole("button", { name: "Cancel order" }).click();

    await expect(page.getByText(/cancelled and kept in history/)).toBeVisible({
      timeout: 10000,
    });
    await expect(page.getByText("New sale")).toBeVisible();

    const after = await rpc<{ orders: { id: number; status: string }[] }>(
      page,
      "order.listDay",
      {},
      adminToken,
    );
    expect(after.orders).toHaveLength(before.orders.length); // no duplicates
    const same = after.orders.find((o) => o.id === orderId)!;
    expect(same.status).toBe("CANCELLED");

    // Orders list shows it immediately.
    await page.locator(".app-nav-item", { hasText: "Orders" }).click();
    await page.getByTestId("orders-search").fill(`#${orderId}`);
    await expect(page.getByTestId(`order-card-${orderId}`)).toContainText("CANCELLED", {
      timeout: 10000,
    });
  }, 180000);

  test("paying an edited order settles the SAME order — no second sale", async () => {
    const { biryaniId, drinkId } = await seedMenu();
    const orderId = await seedConfirmedOrder(biryaniId, drinkId);
    const before = await rpc<{ orders: { id: number }[] }>(page, "order.listDay", {}, adminToken);

    await page.getByRole("button", { name: "Orders" }).click();
    const card = page.getByTestId(`order-card-${orderId}`);
    await expect(card).toBeVisible({ timeout: 10000 });
    await card.getByTestId(`order-edit-${orderId}`).click();
    await expect(page.getByTestId("editing-banner")).toBeVisible({ timeout: 10000 });

    // Guest adds a dessert-equivalent: one more Cold Drink → Rs. 1,140.
    await page.locator(".item-card", { hasText: "Cold Drink" }).click();
    await expect(page.getByTestId("pos-total")).toContainText("Rs. 1,140");

    // Normal payment flow from the same screen.
    await page.getByTestId("edit-pay-cash").click();
    const checkout = page.getByRole("dialog");
    await expect(checkout).toContainText(`Checkout — Order #${orderId}`);
    await expect(checkout.getByTestId("checkout-total")).toContainText("Rs. 1,140");
    await checkout.getByTestId("cash-tendered").fill("1200");
    await expect(checkout.getByTestId("change-due")).toContainText("Rs. 60");
    await checkout.getByTestId("confirm-pay").click();

    // Session closes; receipt references the original order number.
    await expect(page.getByText(/Paid\. Change due/)).toBeVisible({ timeout: 10000 });
    await expect(page.getByText("New sale")).toBeVisible();

    const after = await rpc<{
      orders: {
        id: number;
        status: string;
        totalCents: number;
        payments: { status: string; amountCents: number }[];
      }[];
    }>(page, "order.listDay", {}, adminToken);
    expect(after.orders).toHaveLength(before.orders.length); // still exactly one order
    const paid = after.orders.find((o) => o.id === orderId)!;
    expect(paid.status).toBe("PAID");
    expect(paid.totalCents).toBe(114000);
    expect(paid.payments.filter((p) => p.status === "PAID")).toHaveLength(1);
    expect(paid.payments[0]!.amountCents).toBe(114000);

    // Close the receipt preview, then verify Orders shows PAID once.
    await page.keyboard.press("Escape");
    await page.locator(".app-nav-item", { hasText: "Orders" }).click();
    await page.getByTestId("orders-search").fill(`#${orderId}`);
    const settled = page.getByTestId(`order-card-${orderId}`);
    await expect(settled).toContainText("PAID", { timeout: 10000 });

    // POS is ready for a fresh sale.
    await page.locator(".app-nav-item", { hasText: "POS" }).click();
    await expect(page.getByText("New sale")).toBeVisible();
    await expect(page.getByTestId("editing-banner")).toHaveCount(0);
  }, 180000);

  test("finalized orders never route to the sale screen editor", async () => {
    const { biryaniId } = await seedMenu();
    const order = await rpc<{ id: number }>(page, "order.create", {}, adminToken);
    await rpc(
      page,
      "order.addItem",
      { orderId: order.id, menuItemId: biryaniId, quantity: 1 },
      adminToken,
    );
    await rpc(page, "order.confirm", { orderId: order.id }, adminToken);
    await rpc(page, "order.cancel", { orderId: order.id }, adminToken);

    await page.getByRole("button", { name: "Orders" }).click();
    const card = page.getByTestId(`order-card-${order.id}`);
    await expect(card).toBeVisible({ timeout: 10000 });

    // No Open/Edit affordance on a finalized ticket...
    await expect(card.getByTestId(`order-edit-${order.id}`)).toHaveCount(0);

    // ...and clicking still opens the read-only detail view.
    await card.click();
    const modal = page.getByTestId("order-detail");
    await expect(modal).toBeVisible({ timeout: 10000 });
    await expect(modal.getByTestId("readonly-note")).toContainText("read-only");
    await expect(page.getByTestId("orders-screen")).toBeVisible(); // never left Orders
  }, 120000);
});
