import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { makeDb } from "../helpers/db";
import * as menu from "../../server/services/menu.service";
import * as ord from "../../server/services/order.service";
import type { PrismaClient } from "@prisma/client";

let db: Awaited<ReturnType<typeof makeDb>>;
beforeEach(async () => {
  db = await makeDb();
});
afterEach(async () => {
  await db.cleanup();
});

async function seedItem(prisma: PrismaClient, name: string, priceCents: number) {
  const cat = await menu.createCategory(prisma, { name: `Cat ${name}` });
  return menu.createMenuItem(prisma, { categoryId: cat.id, name, priceCents });
}

async function seedOrderWithStatus(status: string) {
  const item = await seedItem(db.prisma, `Item ${status}`, 500);
  const order = await ord.createOrder(db.prisma);
  await ord.addItem(db.prisma, order.id, item.id, 1);
  if (status === "CONFIRMED") return ord.confirmOrder(db.prisma, order.id);
  if (status === "CANCELLED") return ord.cancelOrder(db.prisma, order.id, { userId: 1 });
  return db.prisma.order.update({ where: { id: order.id }, data: { status } });
}

describe("P4 order day listing", () => {
  it("returns today's orders in every status with items and payments", async () => {
    for (const status of ["DRAFT", "CONFIRMED", "PAID", "COMPLETED", "CANCELLED", "REFUNDED"]) {
      await seedOrderWithStatus(status);
    }
    const result = await ord.listTodayOrders(db.prisma);
    expect(typeof result.date.getTime()).toBe("number");
    expect(result.orders).toHaveLength(6);
    for (const status of ["DRAFT", "CONFIRMED", "PAID", "COMPLETED", "CANCELLED", "REFUNDED"]) {
      expect(result.orders.some((o) => o.status === status)).toBe(true);
    }
    const withItems = result.orders.find((o) => o.orderItems.length > 0);
    expect(withItems).toBeTruthy();
    expect(withItems!.orderItems[0]).toHaveProperty("nameSnapshot");
    expect(withItems!.orderItems[0]).toHaveProperty("quantity");
    expect(Array.isArray(withItems!.payments)).toBe(true);
  });

  it("excludes orders created before local midnight", async () => {
    const item = await seedItem(db.prisma, "Old Burger", 450);
    const stale = await ord.createOrder(db.prisma);
    await ord.addItem(db.prisma, stale.id, item.id, 1);
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    yesterday.setHours(12, 0, 0, 0);
    await db.prisma.order.update({
      where: { id: stale.id },
      data: { createdAt: yesterday },
    });
    const fresh = await ord.createOrder(db.prisma);

    const result = await ord.listTodayOrders(db.prisma);
    expect(result.orders.map((o) => o.id)).toContain(fresh.id);
    expect(result.orders.map((o) => o.id)).not.toContain(stale.id);
  });

  it("orders the queue newest-first and returns verbatim money values", async () => {
    const item = await seedItem(db.prisma, "Paneer Tikka", 700);
    const first = await ord.createOrder(db.prisma);
    await ord.addItem(db.prisma, first.id, item.id, 2);
    const second = await ord.createOrder(db.prisma);
    await ord.addItem(db.prisma, second.id, item.id, 1);

    const result = await ord.listTodayOrders(db.prisma);
    const ids = result.orders.map((o) => o.id);
    expect(ids.indexOf(second.id)).toBeLessThan(ids.indexOf(first.id));
    const listedFirst = result.orders.find((o) => o.id === first.id)!;
    expect(listedFirst.subtotalCents).toBe(1400);
    expect(listedFirst.totalCents).toBe(1400);
  });
});
