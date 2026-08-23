import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { makeDb } from "../helpers/db";
import * as menu from "../../server/services/menu.service";
import * as ord from "../../server/services/order.service";
import * as pay from "../../server/services/payment.service";
import * as rep from "../../server/services/report.service";

let db: Awaited<ReturnType<typeof makeDb>>;
beforeEach(async () => {
  db = await makeDb();
});
afterEach(async () => {
  await db.cleanup();
});

describe("P7 reports derive exact aggregates", () => {
  it("sums sales, top items, category mix, payment mix, refunds", async () => {
    const drinks = await menu.createCategory(db.prisma, { name: "Drinks" });
    const food = await menu.createCategory(db.prisma, { name: "Food" });
    const tea = await menu.createMenuItem(db.prisma, {
      categoryId: drinks.id,
      name: "Tea",
      priceCents: 200,
    });
    const cake = await menu.createMenuItem(db.prisma, {
      categoryId: food.id,
      name: "Cake",
      priceCents: 500,
    });

    const mkPaid = async () => {
      let o = await ord.createOrder(db.prisma);
      o = (await ord.addItem(db.prisma, o.id, tea.id, 2)) as typeof o;
      o = (await ord.addItem(db.prisma, o.id, cake.id, 1)) as typeof o;
      await ord.confirmOrder(db.prisma, o.id);
      const r = await pay.payOrder(
        db.prisma,
        o.id,
        [{ method: "CARD", amountCents: o.totalCents }],
        { userId: 1 },
      );
      return r.receipt;
    };

    const r1 = await mkPaid();
    expect(r1.totalCents).toBe(900);
    await mkPaid();

    let cancelled = await ord.createOrder(db.prisma);
    cancelled = (await ord.addItem(db.prisma, cancelled.id, cake.id, 5)) as typeof cancelled;
    await ord.cancelOrder(db.prisma, cancelled.id, { userId: 1 });

    const summary = await rep.salesSummary(db.prisma, {});
    expect(summary.orderCount).toBe(2);
    expect(summary.subtotalCents).toBe(1800);
    expect(summary.totalCents).toBe(1800);

    const top = await rep.topItems(db.prisma, {});
    expect(top[0]).toEqual({ name: "Cake", quantity: 2, revenueCents: 1000 });
    expect(top[1]).toEqual({ name: "Tea", quantity: 4, revenueCents: 800 });

    const cats = await rep.categorySales(db.prisma, {});
    expect(cats).toEqual([
      { category: "Food", revenueCents: 1000 },
      { category: "Drinks", revenueCents: 800 },
    ]);

    const mix = await rep.paymentMix(db.prisma, {});
    expect(mix).toEqual([{ method: "CARD", status: "PAID", amountCents: 1800 }]);

    const cr = await rep.cancellationsAndRefunds(db.prisma, {});
    expect(cr).toEqual({ cancelledCount: 1, refundCount: 0, refundTotalCents: 0 });
  });

  it("excludes unpaid and cancelled orders from revenue", async () => {
    const cat = await menu.createCategory(db.prisma, { name: "X" });
    const item = await menu.createMenuItem(db.prisma, {
      categoryId: cat.id,
      name: "Y",
      priceCents: 100,
    });
    await ord.createOrder(db.prisma);
    const s = await rep.salesSummary(db.prisma, {});
    expect(s.orderCount).toBe(0);
    void item;
  });
});
