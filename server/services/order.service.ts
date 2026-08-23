import type { PrismaClient } from "@prisma/client";
import { expectedError } from "../lib/errors";
import { computeTotals } from "../lib/money";

export const ORDER_STATUSES = [
  "DRAFT",
  "CONFIRMED",
  "PAID",
  "COMPLETED",
  "CANCELLED",
  "REFUNDED",
] as const;
export const KITCHEN_STATUSES = ["QUEUED", "PREPARING", "READY", "SERVED", "COMPLETED"] as const;
export type KitchenStatus = (typeof KITCHEN_STATUSES)[number];

const KITCHEN_TRANSITIONS: Record<KitchenStatus, KitchenStatus[]> = {
  QUEUED: ["PREPARING"],
  PREPARING: ["READY"],
  READY: ["SERVED"],
  SERVED: ["COMPLETED"],
  COMPLETED: [],
};

export function canTransitionKitchen(from: KitchenStatus, to: KitchenStatus): boolean {
  return KITCHEN_TRANSITIONS[from]?.includes(to) ?? false;
}

export async function createOrder(prisma: PrismaClient) {
  return prisma.order.create({ data: { status: "DRAFT" }, include: { orderItems: true } });
}

export async function getOrder(prisma: PrismaClient, orderId: number) {
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: { orderItems: true, payments: true },
  });
  if (!order) throw expectedError("Order not found.");
  return order;
}

async function recompute(prisma: PrismaClient, orderId: number) {
  const order = await prisma.order.findUniqueOrThrow({
    where: { id: orderId },
    include: { orderItems: true },
  });
  const subtotal = order.orderItems.reduce((sum, li) => sum + li.lineTotalCents, 0);
  const totals = computeTotals({
    subtotalCents: subtotal,
    discountCents: order.discountCents,
    taxRateBps: order.taxRateBps,
  });
  return prisma.order.update({
    where: { id: orderId },
    data: {
      subtotalCents: totals.subtotalCents,
      discountCents: totals.discountCents,
      taxCents: totals.taxCents,
      totalCents: totals.totalCents,
    },
    include: { orderItems: true, payments: true },
  });
}

export async function addItem(
  prisma: PrismaClient,
  orderId: number,
  menuItemId: number,
  quantity: number,
) {
  if (!Number.isInteger(quantity) || quantity <= 0 || quantity > 500) {
    throw expectedError("Quantity must be between 1 and 500.");
  }
  await prisma.$transaction(async (tx) => {
    const order = await tx.order.findUnique({ where: { id: orderId } });
    if (!order) throw expectedError("Order not found.");
    if (order.status !== "DRAFT")
      throw expectedError("Items can only be added while the order is a draft.");
    const item = await tx.menuItem.findUnique({ where: { id: menuItemId } });
    if (!item || !item.isActive) throw expectedError("Menu item not found.");
    if (!item.isAvailable) throw expectedError(`"${item.name}" is currently unavailable.`);
    await tx.orderItem.create({
      data: {
        orderId,
        menuItemId,
        nameSnapshot: item.name,
        unitPriceCents: item.priceCents,
        quantity,
        lineTotalCents: item.priceCents * quantity,
      },
    });
  });
  return recompute(prisma, orderId);
}

export async function removeItem(prisma: PrismaClient, orderId: number, orderItemId: number) {
  await prisma.$transaction(async (tx) => {
    const order = await tx.order.findUnique({ where: { id: orderId } });
    if (!order) throw expectedError("Order not found.");
    if (order.status !== "DRAFT")
      throw expectedError("Items can only be removed while the order is a draft.");
    await tx.orderItem.deleteMany({ where: { id: orderItemId, orderId } });
  });
  return recompute(prisma, orderId);
}

export async function setDiscountAndTax(
  prisma: PrismaClient,
  orderId: number,
  input: { discountCents?: number; discountReason?: string; taxRateBps?: number },
  actor: { userId: number; role: string },
) {
  const patch: { discountCents?: number; discountReason?: string | null; taxRateBps?: number } = {};
  if (input.discountCents !== undefined) {
    if (actor.role !== "MANAGER" && actor.role !== "ADMIN") {
      throw expectedError("Only managers may apply discounts.");
    }
    if (!Number.isInteger(input.discountCents) || input.discountCents < 0) {
      throw expectedError("Discount must be a non-negative amount.");
    }
    if (input.discountCents > 0 && !input.discountReason?.trim()) {
      throw expectedError("A reason is required for discounts.");
    }
    patch.discountCents = input.discountCents;
    patch.discountReason = input.discountReason?.trim() ?? null;
  }
  if (input.taxRateBps !== undefined) {
    if (!Number.isInteger(input.taxRateBps) || input.taxRateBps < 0 || input.taxRateBps > 10000) {
      throw expectedError("Tax rate must be between 0 and 10000 basis points.");
    }
    patch.taxRateBps = input.taxRateBps;
  }
  await prisma.order.update({ where: { id: orderId }, data: patch });
  return recompute(prisma, orderId);
}

export async function confirmOrder(prisma: PrismaClient, orderId: number) {
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: { orderItems: true },
  });
  if (!order) throw expectedError("Order not found.");
  if (order.status !== "DRAFT") throw expectedError("Only draft orders can be confirmed.");
  if (order.orderItems.length === 0) throw expectedError("Cannot confirm an empty order.");
  return prisma.order.update({
    where: { id: orderId },
    data: { status: "CONFIRMED", kitchenStatus: "QUEUED" },
    include: { orderItems: true, payments: true },
  });
}

export async function cancelOrder(
  prisma: PrismaClient,
  orderId: number,
  _actor: { userId: number },
) {
  await prisma.$transaction(async (tx) => {
    const order = await tx.order.findUnique({
      where: { id: orderId },
      include: { payments: true },
    });
    if (!order) throw expectedError("Order not found.");
    if (!["DRAFT", "CONFIRMED"].includes(order.status)) {
      throw expectedError("Paid orders must be refunded instead of cancelled.");
    }
    if (order.payments.some((p) => p.status === "PAID")) {
      throw expectedError("This order has captured payments and must be refunded.");
    }
    await tx.order.update({
      where: { id: orderId },
      data: { status: "CANCELLED", kitchenStatus: null },
    });
  });
  return getOrder(prisma, orderId);
}

export async function advanceKitchen(prisma: PrismaClient, orderId: number, to: KitchenStatus) {
  await prisma.$transaction(async (tx) => {
    const order = await tx.order.findUnique({ where: { id: orderId } });
    if (!order) throw expectedError("Order not found.");
    if (!order.kitchenStatus) throw expectedError("This order is not in the kitchen queue.");
    if (!canTransitionKitchen(order.kitchenStatus as KitchenStatus, to)) {
      throw expectedError(`Cannot move an order from ${order.kitchenStatus} to ${to}.`);
    }
    await tx.order.update({
      where: { id: orderId },
      data: { kitchenStatus: to, status: to === "COMPLETED" ? "COMPLETED" : order.status },
    });
  });
  return getOrder(prisma, orderId);
}

export async function kitchenBoard(prisma: PrismaClient) {
  return prisma.order.findMany({
    where: { kitchenStatus: { not: null, notIn: ["COMPLETED"] } },
    include: { orderItems: true },
    orderBy: { createdAt: "asc" },
  });
}
