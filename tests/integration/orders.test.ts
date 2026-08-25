import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { makeDb } from "../helpers/db";
import * as menu from "../../server/services/menu.service";
import * as ord from "../../server/services/order.service";

let db: Awaited<ReturnType<typeof makeDb>>;
beforeEach(async () => {
  db = await makeDb();
});
afterEach(async () => {
  await db.cleanup();
});

async function seededItem(priceCents = 450) {
  const cat = await menu.createCategory(db.prisma, { name: "Mains" });
  return menu.createMenuItem(db.prisma, { categoryId: cat.id, name: "Burger", priceCents });
}

describe("P3 order lifecycle and totals", () => {
  it("computes subtotal, discount and tax deterministically", async () => {
    const item = await seededItem(450);
    let order = await ord.createOrder(db.prisma);
    order = (await ord.addItem(db.prisma, order.id, item.id, 2)) as typeof order;
    expect(order.subtotalCents).toBe(900);
    const mgr = { userId: 1, role: "MANAGER" };
    order = (await ord.setDiscountAndTax(
      db.prisma,
      order.id,
      { discountCents: 100, discountReason: "loyalty", taxRateBps: 850 },
      mgr,
    )) as typeof order;
    expect(order.discountCents).toBe(100);
    expect(order.taxCents).toBe(68);
    expect(order.totalCents).toBe(868);
  });

  it("rounds tax half-up", async () => {
    const item = await seededItem(333);
    let order = await ord.createOrder(db.prisma);
    order = (await ord.addItem(db.prisma, order.id, item.id, 1)) as typeof order;
    order = (await ord.setDiscountAndTax(
      db.prisma,
      order.id,
      { taxRateBps: 500 },
      { userId: 1, role: "ADMIN" },
    )) as typeof order;
    expect(order.taxCents).toBe(17);
    void Math.round((333 * 500) / 10000);
  });

  it("enforces guards across lifecycle", async () => {
    const item = await seededItem();
    const order = await ord.createOrder(db.prisma);
    await expect(ord.confirmOrder(db.prisma, order.id)).rejects.toThrow(/empty/);
    await ord.addItem(db.prisma, order.id, item.id, 1);
    const cashier = { userId: 9, role: "CASHIER" };
    await expect(
      ord.setDiscountAndTax(
        db.prisma,
        order.id,
        { discountCents: 50, discountReason: "x" },
        cashier,
      ),
    ).rejects.toThrow(/managers/i);
    const confirmed = await ord.confirmOrder(db.prisma, order.id);
    expect(confirmed.kitchenStatus).toBe("QUEUED");
    // FR-012: confirmed-but-unpaid orders remain editable until payment is captured.
    const edited = (await ord.addItem(db.prisma, order.id, item.id, 1)) as typeof order;
    expect(edited.orderItems).toHaveLength(2);
    await db.prisma.payment.create({
      data: { orderId: order.id, method: "CASH", amountCents: edited.totalCents, status: "PAID" },
    });
    await db.prisma.order.update({ where: { id: order.id }, data: { status: "PAID" } });
    await expect(ord.addItem(db.prisma, order.id, item.id, 1)).rejects.toThrow(
      /no longer be edited/i,
    );
  });

  it("kitchen transition matrix rejects skips", async () => {
    const item = await seededItem();
    let o = await ord.createOrder(db.prisma);
    o = (await ord.addItem(db.prisma, o.id, item.id, 1)) as typeof o;
    await ord.confirmOrder(db.prisma, o.id);
    await expect(ord.advanceKitchen(db.prisma, o.id, "READY")).rejects.toThrow(/Cannot move/);
    await ord.advanceKitchen(db.prisma, o.id, "PREPARING");
    await ord.advanceKitchen(db.prisma, o.id, "READY");
    await ord.advanceKitchen(db.prisma, o.id, "SERVED");
    const done = await ord.advanceKitchen(db.prisma, o.id, "COMPLETED");
    expect(done.status).toBe("COMPLETED");
    const board = await ord.kitchenBoard(db.prisma);
    expect(board).toHaveLength(0);
  });
});
