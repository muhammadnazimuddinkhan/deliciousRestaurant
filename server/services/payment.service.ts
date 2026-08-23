import type { PrismaClient } from "@prisma/client";
import { expectedError } from "../lib/errors";
import { reverseSaleDeductions } from "./inventory.service";
import { recordAudit } from "./audit.service";

export const PAYMENT_STATUSES = ["PENDING", "PAID", "FAILED", "CANCELLED", "REFUNDED"] as const;
const METHODS = ["CASH", "CARD"] as const;
export type Method = (typeof METHODS)[number];

interface Tender {
  method: string;
  amountCents: number;
  tenderedCents?: number;
}

export async function payOrder(
  prisma: PrismaClient,
  orderId: number,
  tenders: Tender[],
  actor: { userId: number },
) {
  if (!Array.isArray(tenders) || tenders.length === 0)
    throw expectedError("At least one payment is required.");
  for (const t of tenders) {
    if (!METHODS.includes(t.method as Method)) throw expectedError("Unsupported payment method.");
    if (!Number.isInteger(t.amountCents) || t.amountCents <= 0) {
      throw expectedError("Payment amounts must be positive.");
    }
    if (t.method === "CASH" && t.tenderedCents !== undefined && t.tenderedCents < t.amountCents) {
      throw expectedError("Cash tendered is less than the amount applied.");
    }
  }

  return prisma.$transaction(async (tx) => {
    const order = await tx.order.findUnique({
      where: { id: orderId },
      include: { payments: true, orderItems: true },
    });
    if (!order) throw expectedError("Order not found.");
    if (["PAID", "COMPLETED", "REFUNDED", "CANCELLED"].includes(order.status)) {
      throw expectedError(
        `Order is already ${order.status.toLowerCase()} and cannot accept payment.`,
      );
    }
    if (order.orderItems.length === 0) throw expectedError("Cannot pay for an empty order.");
    const priorPaid = order.payments
      .filter((p) => p.status === "PAID")
      .reduce((s, p) => s + p.amountCents, 0);
    const outstanding = order.totalCents - priorPaid;
    const appliedNow = tenders.reduce((s, t) => s + t.amountCents, 0);
    if (appliedNow > outstanding) {
      throw expectedError(
        "Payment exceeds the outstanding balance. Adjust amounts or discounts first.",
      );
    }

    const fullyPaid = priorPaid + appliedNow >= order.totalCents;

    let cashTenderedTotal = 0;
    let cashAppliedTotal = 0;
    for (const t of tenders) {
      if (t.method !== "CASH") continue;
      cashAppliedTotal += t.amountCents;
      cashTenderedTotal += t.tenderedCents ?? t.amountCents;
    }
    const change = fullyPaid ? Math.max(0, cashTenderedTotal - cashAppliedTotal) : 0;

    await applySaleDeductionsInTx();

    async function applySaleDeductionsInTx() {
      const links = await tx.menuItemInventoryLink.findMany({
        where: { menuItemId: { in: order!.orderItems.map((oi) => oi.menuItemId) } },
      });
      if (links.length === 0) return;
      for (const oi of order!.orderItems) {
        const itemLinks = links.filter((l) => l.menuItemId === oi.menuItemId);
        for (const link of itemLinks) {
          const inv = await tx.inventoryItem.findUnique({ where: { id: link.inventoryItemId } });
          if (!inv || !inv.isActive) continue;
          const delta = -(link.quantityPerUnit * oi.quantity);
          const next = inv.quantity + delta;
          if (next < 0) {
            throw expectedError(
              `Cannot complete payment: ingredient "${inv.name}" has insufficient stock (${inv.quantity} ${inv.unit}).`,
            );
          }
        }
      }
      for (const link of links) {
        const perOrderQty = order!.orderItems
          .filter((oi) => oi.menuItemId === link.menuItemId)
          .reduce((s, oi) => s + oi.quantity, 0);
        if (perOrderQty === 0) continue;
        const inv = await tx.inventoryItem.findUnique({ where: { id: link.inventoryItemId } });
        if (!inv || !inv.isActive) continue;
        const delta = -(link.quantityPerUnit * perOrderQty);
        await tx.inventoryItem.update({
          where: { id: inv.id },
          data: { quantity: inv.quantity + delta },
        });
        await tx.stockMovement.create({
          data: {
            inventoryItemId: inv.id,
            deltaQuantity: delta,
            reason: `Sale for order #${orderId}`,
            operationType: "sale_deduction",
            referenceType: "Order",
            referenceId: orderId,
            userId: actor.userId,
          },
        });
      }
    }

    for (const t of tenders) {
      const isLastAndCash = t.method === "CASH";
      await tx.payment.create({
        data: {
          orderId,
          method: t.method,
          amountCents: t.amountCents,
          tenderedCents: t.tenderedCents ?? null,
          changeCents: isLastAndCash ? change : 0,
          status: "PAID",
        },
      });
    }

    const updated = await tx.order.update({
      where: { id: orderId },
      data: { status: fullyPaid ? "PAID" : "CONFIRMED", paidAt: fullyPaid ? new Date() : null },
      include: { payments: true, orderItems: true },
    });

    return {
      orderId,
      status: updated.status,
      totalCents: updated.totalCents,
      changeCents: change,
      receipt: buildReceipt(updated),
    };
  });
}

interface OrderLike {
  id: number;
  status: string;
  subtotalCents: number;
  discountCents: number;
  taxRateBps: number;
  taxCents: number;
  totalCents: number;
  createdAt: Date;
  paidAt: Date | null;
  orderItems: {
    nameSnapshot: string;
    unitPriceCents: number;
    quantity: number;
    lineTotalCents: number;
  }[];
  payments: {
    method: string;
    amountCents: number;
    tenderedCents: number | null;
    changeCents: number;
    status: string;
  }[];
}

export function buildReceipt(order: OrderLike) {
  return {
    orderId: order.id,
    createdAt: order.createdAt,
    paidAt: order.paidAt,
    lines: order.orderItems.map((li) => ({
      name: li.nameSnapshot,
      quantity: li.quantity,
      unitPriceCents: li.unitPriceCents,
      lineTotalCents: li.lineTotalCents,
    })),
    subtotalCents: order.subtotalCents,
    discountCents: order.discountCents,
    taxRateBps: order.taxRateBps,
    taxCents: order.taxCents,
    totalCents: order.totalCents,
    payments: order.payments.map((p) => ({
      method: p.method,
      amountCents: p.amountCents,
      tenderedCents: p.tenderedCents,
      changeCents: p.changeCents,
      status: p.status,
    })),
  };
}

export async function refundOrder(
  prisma: PrismaClient,
  orderId: number,
  reason: string,
  actor: { userId: number; role: string },
) {
  if (actor.role !== "MANAGER" && actor.role !== "ADMIN") {
    throw expectedError("Only managers may issue refunds.");
  }
  if (!reason?.trim()) throw expectedError("A reason is required for refunds.");

  return prisma
    .$transaction(async (tx) => {
      const order = await tx.order.findUnique({
        where: { id: orderId },
        include: { payments: true },
      });
      if (!order) throw expectedError("Order not found.");
      if (order.status !== "PAID" && order.status !== "COMPLETED") {
        throw expectedError("Only fully paid orders can be refunded.");
      }
      await tx.payment.updateMany({
        where: { orderId, status: "PAID" },
        data: { status: "REFUNDED", refundReason: reason.trim(), refundedAt: new Date() },
      });
      await tx.order.update({
        where: { id: orderId },
        data: { status: "REFUNDED", kitchenStatus: null },
      });
    })
    .then(async () => {
      await reverseSaleDeductions(prisma, orderId, actor.userId);
      await recordAudit(prisma, {
        userId: actor.userId,
        action: "payment.refund",
        entityType: "Order",
        entityId: orderId,
        detail: reason.trim(),
      });
      return getOrderWithPayments(prisma, orderId);
    });
}

async function getOrderWithPayments(prisma: PrismaClient, orderId: number) {
  const order = await prisma.order.findUniqueOrThrow({
    where: { id: orderId },
    include: { payments: true, orderItems: true },
  });
  return { orderId, status: order.status, receipt: buildReceipt(order) };
}
