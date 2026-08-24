import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { makeDb } from "../helpers/db";
import { createCategory, createMenuItem } from "../../server/services/menu.service";
import { createOrder, addItem } from "../../server/services/order.service";
import * as rep from "../../server/services/report.service";

let db: Awaited<ReturnType<typeof makeDb>>;
beforeEach(async () => {
  db = await makeDb();
});
afterEach(async () => {
  await db.cleanup();
});

describe("report.recentOrders (read-only dashboard listing)", () => {
  it("returns newest orders first with stored totals verbatim", async () => {
    const cat = await createCategory(db.prisma, { name: "Food" });
    const item = await createMenuItem(db.prisma, {
      categoryId: cat.id,
      name: "Roll",
      priceCents: 25000,
    });

    const ids: number[] = [];
    for (let i = 0; i < 3; i++) {
      const o = await createOrder(db.prisma);
      await addItem(db.prisma, o.id, item.id, i + 1);
      ids.push(o.id);
    }

    const res = await rep.recentOrders(db.prisma, 10);
    expect(res.map((r) => r.id)).toEqual([...ids].reverse());
    expect(res[2].totalCents).toBe(25000);
    expect(res[1].totalCents).toBe(50000);
    expect(res[0].totalCents).toBe(75000);
    expect(res[0]).toHaveProperty("createdAt");
    expect(res.every((r) => typeof r.status === "string")).toBe(true);
  });

  it("clamps limit to 1..50", async () => {
    expect((await rep.recentOrders(db.prisma, 0)).length).toBeLessThanOrEqual(1);
    const many = await rep.recentOrders(db.prisma, 999);
    expect(many.length).toBe(0);
  });
});
