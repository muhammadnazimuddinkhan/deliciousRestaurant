import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { makeDb } from "../helpers/db";
import * as menu from "../../server/services/menu.service";

let db: Awaited<ReturnType<typeof makeDb>>;
beforeEach(async () => {
  db = await makeDb();
});
afterEach(async () => {
  await db.cleanup();
});

describe("P2 menu management", () => {
  it("creates categories with unique-name guard", async () => {
    const c = await menu.createCategory(db.prisma, { name: "Coffee" });
    expect(c.id).toBeGreaterThan(0);
    await expect(menu.createCategory(db.prisma, { name: " Coffee " })).rejects.toThrow(
      /already exists/,
    );
  });

  it("rejects blank names and non-positive prices", async () => {
    const cat = await menu.createCategory(db.prisma, { name: "Food" });
    await expect(
      menu.createMenuItem(db.prisma, { categoryId: cat.id, name: "  ", priceCents: 100 }),
    ).rejects.toThrow(/required/);
    await expect(
      menu.createMenuItem(db.prisma, { categoryId: cat.id, name: "Fries", priceCents: 0 }),
    ).rejects.toThrow(/positive/);
    await expect(
      menu.createMenuItem(db.prisma, {
        categoryId: cat.id,
        name: "Fries",
        priceCents: 3.5 as unknown as number,
      }),
    ).rejects.toThrow(/positive/);
  });

  it("lists categories with nested active items", async () => {
    const cat = await menu.createCategory(db.prisma, { name: "Drinks" });
    await menu.createMenuItem(db.prisma, { categoryId: cat.id, name: "Tea", priceCents: 250 });
    const list = await menu.listCategories(db.prisma);
    expect(list[0].items).toHaveLength(1);
    expect(list[0].items[0].priceCents).toBe(250);
  });

  it("deactivates used items instead of deleting; deletes unused", async () => {
    const cat = await menu.createCategory(db.prisma, { name: "Bakery" });
    const a = await menu.createMenuItem(db.prisma, {
      categoryId: cat.id,
      name: "Croissant",
      priceCents: 300,
    });
    const order = await db.prisma.order.create({ data: { status: "DRAFT" } });
    await db.prisma.orderItem.create({
      data: {
        orderId: order.id,
        menuItemId: a.id,
        nameSnapshot: a.name,
        unitPriceCents: 300,
        quantity: 1,
        lineTotalCents: 300,
      },
    });
    const result = await menu.deactivateMenuItem(db.prisma, a.id);
    expect(result?.isActive).toBe(false);

    const b = await menu.createMenuItem(db.prisma, {
      categoryId: cat.id,
      name: "Muffin",
      priceCents: 200,
    });
    expect(await menu.deactivateMenuItem(db.prisma, b.id)).toBeNull();
    expect(await db.prisma.menuItem.count()).toBe(1);
  });
});
