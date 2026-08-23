import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { makeDb } from "../helpers/db";
import * as menu from "../../server/services/menu.service";
import * as inv from "../../server/services/inventory.service";
import * as ord from "../../server/services/order.service";
import * as pay from "../../server/services/payment.service";
import * as drawerSvc from "../../server/services/drawer.service";

let db: Awaited<ReturnType<typeof makeDb>>;
beforeEach(async () => {
  db = await makeDb();
});
afterEach(async () => {
  await db.cleanup();
});

const MGR = { userId: 1, role: "MANAGER" };

async function confirmedOrderWithRecipe(stockQty = 1000) {
  const ing = await inv.createInventoryItem(db.prisma, {
    name: "Patty",
    unit: "g",
    quantity: stockQty,
  });
  const cat = await menu.createCategory(db.prisma, { name: "Grill" });
  const item = await menu.createMenuItem(db.prisma, {
    categoryId: cat.id,
    name: "Burger",
    priceCents: 450,
  });
  await inv.linkRecipe(db.prisma, item.id, ing.id, 150);
  let o = await ord.createOrder(db.prisma);
  o = (await ord.addItem(db.prisma, o.id, item.id, 2)) as typeof o;
  await ord.confirmOrder(db.prisma, o.id);
  return { orderId: o.id, ingId: ing.id, total: o.totalCents };
}

describe("P5 payments", () => {
  it("applies cash change correctly", async () => {
    const { orderId } = await confirmedOrderWithRecipe();
    const res = await pay.payOrder(
      db.prisma,
      orderId,
      [{ method: "CASH", amountCents: 900, tenderedCents: 1000 }],
      { userId: 2 },
    );
    expect(res.status).toBe("PAID");
    expect(res.changeCents).toBe(100);
    expect(res.receipt.totalCents).toBe(900);
  });

  it("supports split cash+card and partial then completion", async () => {
    const { orderId } = await confirmedOrderWithRecipe();
    const half = await pay.payOrder(
      db.prisma,
      orderId,
      [
        { method: "CARD", amountCents: 400 },
        { method: "CASH", amountCents: 50, tenderedCents: 60 },
      ],
      { userId: 2 },
    );
    expect(half.status).toBe("CONFIRMED");
    expect(half.changeCents).toBe(0);
    const rest = await pay.payOrder(
      db.prisma,
      orderId,
      [{ method: "CASH", amountCents: 450, tenderedCents: 450 }],
      { userId: 2 },
    );
    expect(rest.status).toBe("PAID");
  });

  it("rejects double payment and overpayment atomically", async () => {
    const { orderId } = await confirmedOrderWithRecipe();
    await pay.payOrder(db.prisma, orderId, [{ method: "CARD", amountCents: 900 }], { userId: 2 });
    await expect(
      pay.payOrder(db.prisma, orderId, [{ method: "CARD", amountCents: 1 }], { userId: 2 }),
    ).rejects.toThrow(/already paid/);
    const o2 = await ord.createOrder(db.prisma);
    await expect(
      pay.payOrder(db.prisma, o2.id, [{ method: "CASH", amountCents: 10 }], { userId: 2 }),
    ).rejects.toThrow(/empty/);
  });

  it("rolls back stock when insufficient at payment time", async () => {
    const { orderId, ingId, total } = await confirmedOrderWithRecipe(200);
    await expect(
      pay.payOrder(
        db.prisma,
        orderId,
        [{ method: "CASH", amountCents: total, tenderedCents: total }],
        { userId: 2 },
      ),
    ).rejects.toThrow(/insufficient stock/);
    const fresh = await db.prisma.inventoryItem.findUniqueOrThrow({ where: { id: ingId } });
    expect(fresh.quantity).toBe(200);
    const stillUnpaid = await db.prisma.order.findUniqueOrThrow({ where: { id: orderId } });
    expect(stillUnpaid.status).toBe("CONFIRMED");
    expect(await db.prisma.payment.count()).toBe(0);
    void fresh.quantity;
  });

  it("manager-only refund restores stock and marks payments refunded", async () => {
    const { orderId, ingId } = await confirmedOrderWithRecipe();
    await pay.payOrder(
      db.prisma,
      orderId,
      [{ method: "CASH", amountCents: 900, tenderedCents: 900 }],
      { userId: 2 },
    );
    await expect(
      pay.refundOrder(db.prisma, orderId, "customer complaint", { userId: 3, role: "CASHIER" }),
    ).rejects.toThrow(/managers/i);
    const res = await pay.refundOrder(db.prisma, orderId, "customer complaint", MGR);
    expect(res.status).toBe("REFUNDED");
    const fresh = await db.prisma.inventoryItem.findUniqueOrThrow({ where: { id: ingId } });
    expect(fresh.quantity).toBeCloseTo(1000);
    const payments = await db.prisma.payment.findMany();
    expect(payments.every((p) => p.status === "REFUNDED")).toBe(true);
    const auditRow = await db.prisma.auditEvent.findFirst({ where: { action: "payment.refund" } });
    expect(auditRow).not.toBeNull();
  });
});

describe("P5 cash drawer", () => {
  it("open/close with variance math and duplicate-open guard", async () => {
    await drawerSvc.openDrawer(db.prisma, 10000, 1);
    await expect(drawerSvc.openDrawer(db.prisma, 5000, 1)).rejects.toThrow(/already open/);
    const { orderId } = await confirmedOrderWithRecipe();
    await pay.payOrder(
      db.prisma,
      orderId,
      [{ method: "CASH", amountCents: 900, tenderedCents: 1000 }],
      { userId: 2 },
    );
    const current = await drawerSvc.currentDrawer(db.prisma);
    expect(current?.expectedCashCents).toBe(10900);
    await expect(drawerSvc.closeDrawer(db.prisma, 10900, 2, "CASHIER")).rejects.toThrow(
      /managers/i,
    );
    const closed = await drawerSvc.closeDrawer(db.prisma, 10800, 1, "MANAGER");
    expect(closed.varianceCents).toBe(-100);
    expect(await drawerSvc.currentDrawer(db.prisma)).toBeNull();
  });
});
