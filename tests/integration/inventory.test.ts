import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { makeDb } from "../helpers/db";
import * as inv from "../../server/services/inventory.service";
import { expectedError } from "../../server/lib/errors";

let db: Awaited<ReturnType<typeof makeDb>>;
beforeEach(async () => {
  db = await makeDb();
});
afterEach(async () => {
  await db.cleanup();
});

describe("P4 inventory ledger", () => {
  it("writes opening movement and adjustment movements", async () => {
    const item = await inv.createInventoryItem(db.prisma, {
      name: "Beans",
      unit: "kg",
      quantity: 10,
      lowStockThreshold: 2,
    });
    await inv.adjustStock(db.prisma, {
      inventoryItemId: item.id,
      deltaQuantity: -2.5,
      reason: "Wastage spill",
      operationType: "wastage",
    });
    const history = await inv.movementHistory(db.prisma, item.id);
    expect(history).toHaveLength(2);
    expect(history.map((h) => h.operationType)).toEqual(["wastage", "purchase"]);
    const fresh = await db.prisma.inventoryItem.findUniqueOrThrow({ where: { id: item.id } });
    expect(fresh.quantity).toBeCloseTo(7.5);
  });

  it("blocks negative stock atomically", async () => {
    const item = await inv.createInventoryItem(db.prisma, { name: "Milk", unit: "L", quantity: 1 });
    await expect(
      inv.adjustStock(db.prisma, {
        inventoryItemId: item.id,
        deltaQuantity: -5,
        reason: "oops",
        operationType: "adjustment",
      }),
    ).rejects.toThrow(/negative/);
    const fresh = await db.prisma.inventoryItem.findUniqueOrThrow({ where: { id: item.id } });
    expect(fresh.quantity).toBe(1);
    expect(await db.prisma.stockMovement.count()).toBe(1);
  });

  it("flags low stock", async () => {
    await inv.createInventoryItem(db.prisma, {
      name: "Sugar",
      unit: "kg",
      quantity: 0.5,
      lowStockThreshold: 1,
    });
    await inv.createInventoryItem(db.prisma, {
      name: "Flour",
      unit: "kg",
      quantity: 9,
      lowStockThreshold: 1,
    });
    const low = await inv.lowStockItems(db.prisma);
    expect(low.map((i) => i.name)).toEqual(["Sugar"]);
  });

  it("applies sale deductions and reversals transactionally", async () => {
    const ing = await inv.createInventoryItem(db.prisma, {
      name: "Espresso",
      unit: "g",
      quantity: 1000,
    });
    const cat = await db.prisma.category.create({ data: { name: "C" } });
    const mi = await db.prisma.menuItem.create({
      data: { categoryId: cat.id, name: "Latte", priceCents: 400 },
    });
    await inv.linkRecipe(db.prisma, mi.id, ing.id, 18);
    const order = await db.prisma.order.create({ data: { status: "PAID" } });
    await inv.applySaleDeductions(db.prisma, [{ menuItemId: mi.id, quantity: 2 }], order.id, null);
    let fresh = await db.prisma.inventoryItem.findUniqueOrThrow({ where: { id: ing.id } });
    expect(fresh.quantity).toBeCloseTo(964);
    await inv.reverseSaleDeductions(db.prisma, order.id, null);
    fresh = await db.prisma.inventoryItem.findUniqueOrThrow({ where: { id: ing.id } });
    expect(fresh.quantity).toBeCloseTo(1000);
    void expectedError;
  });

  it("prevents sale deduction below zero", async () => {
    const ing = await inv.createInventoryItem(db.prisma, {
      name: "Choco",
      unit: "g",
      quantity: 10,
    });
    const cat = await db.prisma.category.create({ data: { name: "C2" } });
    const mi = await db.prisma.menuItem.create({
      data: { categoryId: cat.id, name: "Mocha", priceCents: 500 },
    });
    await inv.linkRecipe(db.prisma, mi.id, ing.id, 50);
    const order = await db.prisma.order.create({ data: { status: "CONFIRMED" } });
    await expect(
      inv.applySaleDeductions(db.prisma, [{ menuItemId: mi.id, quantity: 1 }], order.id),
    ).rejects.toThrow(/insufficient stock/);
    const fresh = await db.prisma.inventoryItem.findUniqueOrThrow({ where: { id: ing.id } });
    expect(fresh.quantity).toBe(10);
  });
});
