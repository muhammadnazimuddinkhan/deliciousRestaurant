import type { PrismaClient } from "@prisma/client";
import { expectedError } from "../lib/errors";

export interface InventoryItemInput {
  name: string;
  unit: string;
  quantity?: number;
  lowStockThreshold?: number;
}
export interface AdjustmentInput {
  inventoryItemId: number;
  deltaQuantity: number;
  reason: string;
  operationType: "purchase" | "adjustment" | "wastage" | "stocktake";
  userId?: number | null;
}

export async function createInventoryItem(prisma: PrismaClient, input: InventoryItemInput) {
  const name = (input.name ?? "").trim();
  const unit = (input.unit ?? "").trim();
  if (!name || !unit) throw expectedError("Item name and unit are required.");
  if (input.quantity !== undefined && input.quantity < 0)
    throw expectedError("Opening quantity cannot be negative.");
  try {
    const [item] = await prisma.$transaction([
      prisma.inventoryItem.create({
        data: {
          name,
          unit,
          quantity: input.quantity ?? 0,
          lowStockThreshold: input.lowStockThreshold ?? 0,
        },
      }),
    ]);
    if ((input.quantity ?? 0) > 0) {
      await prisma.stockMovement.create({
        data: {
          inventoryItemId: item.id,
          deltaQuantity: input.quantity ?? 0,
          reason: "Opening stock",
          operationType: "purchase",
          userId: null,
        },
      });
    }
    return item;
  } catch (e) {
    if (e instanceof Error && e.message.includes("Unique"))
      throw expectedError(`Inventory item "${name}" already exists.`);
    throw e;
  }
}

export async function listInventory(prisma: PrismaClient) {
  return prisma.inventoryItem.findMany({ where: { isActive: true }, orderBy: { name: "asc" } });
}

export async function adjustStock(prisma: PrismaClient, input: AdjustmentInput) {
  if (!Number.isFinite(input.deltaQuantity))
    throw expectedError("Adjustment quantity must be a number.");
  if (!input.reason?.trim()) throw expectedError("A reason is required for stock adjustments.");
  const result = await prisma.$transaction(async (tx) => {
    const item = await tx.inventoryItem.findUnique({ where: { id: input.inventoryItemId } });
    if (!item || !item.isActive) throw expectedError("Inventory item not found.");
    const next = item.quantity + input.deltaQuantity;
    if (next < 0) {
      throw expectedError(
        `Adjustment would make "${item.name}" negative (${item.quantity} ${item.unit} available).`,
      );
    }
    await tx.inventoryItem.update({ where: { id: item.id }, data: { quantity: next } });
    return tx.stockMovement.create({
      data: {
        inventoryItemId: item.id,
        deltaQuantity: input.deltaQuantity,
        reason: input.reason.trim(),
        operationType: input.operationType,
        userId: input.userId ?? null,
      },
    });
  });
  return result;
}

export async function movementHistory(prisma: PrismaClient, inventoryItemId: number, limit = 50) {
  return prisma.stockMovement.findMany({
    where: { inventoryItemId },
    orderBy: { createdAt: "desc" },
    take: limit,
  });
}

export async function lowStockItems(prisma: PrismaClient) {
  return prisma.inventoryItem
    .findMany({
      where: { isActive: true },
      orderBy: { name: "asc" },
    })
    .then((items) => items.filter((i) => i.quantity <= i.lowStockThreshold));
}

export async function linkRecipe(
  prisma: PrismaClient,
  menuItemId: number,
  inventoryItemId: number,
  quantityPerUnit: number,
) {
  if (quantityPerUnit <= 0) throw expectedError("Quantity per unit must be positive.");
  return prisma.menuItemInventoryLink.upsert({
    where: { menuItemId_inventoryItemId: { menuItemId, inventoryItemId } },
    update: { quantityPerUnit },
    create: { menuItemId, inventoryItemId, quantityPerUnit },
  });
}

export async function applySaleDeductions(
  prisma: PrismaClient,
  lines: { menuItemId: number; quantity: number }[],
  referenceId: number,
  userId?: number | null,
): Promise<void> {
  await prisma.$transaction(async (tx) => {
    for (const line of lines) {
      const links = await tx.menuItemInventoryLink.findMany({
        where: { menuItemId: line.menuItemId },
      });
      for (const link of links) {
        const item = await tx.inventoryItem.findUnique({ where: { id: link.inventoryItemId } });
        if (!item || !item.isActive) continue;
        const delta = -(link.quantityPerUnit * line.quantity);
        const next = item.quantity + delta;
        if (next < 0) {
          throw expectedError(
            `Cannot complete order: ingredient "${item.name}" has insufficient stock (${item.quantity} ${item.unit} needed ${(delta * -1).toFixed(2)}).`,
          );
        }
        await tx.inventoryItem.update({ where: { id: item.id }, data: { quantity: next } });
        await tx.stockMovement.create({
          data: {
            inventoryItemId: item.id,
            deltaQuantity: delta,
            reason: `Sale of menu item #${line.menuItemId}`,
            operationType: "sale_deduction",
            referenceType: "Order",
            referenceId,
            userId: userId ?? null,
          },
        });
      }
    }
  });
}

export async function reverseSaleDeductions(
  prisma: PrismaClient,
  orderId: number,
  userId?: number | null,
): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const sales = await tx.stockMovement.findMany({
      where: { operationType: "sale_deduction", referenceType: "Order", referenceId: orderId },
    });
    for (const sale of sales) {
      await tx.inventoryItem.update({
        where: { id: sale.inventoryItemId },
        data: { quantity: { increment: sale.deltaQuantity * -1 } },
      });
      await tx.stockMovement.create({
        data: {
          inventoryItemId: sale.inventoryItemId,
          deltaQuantity: sale.deltaQuantity * -1,
          reason: `Refund reversal for order #${orderId}`,
          operationType: "sale_reversal",
          referenceType: "Order",
          referenceId: orderId,
          userId: userId ?? null,
        },
      });
    }
  });
}
