import type { PrismaClient } from "@prisma/client";

const REVENUE_STATUSES = ["PAID", "COMPLETED"];

export interface DateRange {
  from: Date;
  to: Date;
}

function parseRange(input: { from?: string; to?: string }): DateRange {
  const to = input.to ? new Date(input.to) : new Date();
  const from = input.from ? new Date(input.from) : new Date(to.getTime() - 30 * 24 * 3600 * 1000);
  from.setHours(0, 0, 0, 0);
  to.setHours(23, 59, 59, 999);
  return { from, to };
}

export async function salesSummary(prisma: PrismaClient, input: { from?: string; to?: string }) {
  const { from, to } = parseRange(input);
  const orders = await prisma.order.findMany({
    where: { status: { in: REVENUE_STATUSES }, paidAt: { gte: from, lte: to } },
    select: { subtotalCents: true, discountCents: true, taxCents: true, totalCents: true },
  });
  return {
    from,
    to,
    orderCount: orders.length,
    subtotalCents: orders.reduce((s, o) => s + o.subtotalCents, 0),
    discountCents: orders.reduce((s, o) => s + o.discountCents, 0),
    taxCents: orders.reduce((s, o) => s + o.taxCents, 0),
    totalCents: orders.reduce((s, o) => s + o.totalCents, 0),
  };
}

export async function topItems(
  prisma: PrismaClient,
  input: { from?: string; to?: string; limit?: number },
) {
  const { from, to } = parseRange(input);
  const rows = await prisma.orderItem.groupBy({
    by: ["nameSnapshot"],
    where: { order: { status: { in: REVENUE_STATUSES }, paidAt: { gte: from, lte: to } } },
    _sum: { quantity: true, lineTotalCents: true },
    orderBy: { _sum: { lineTotalCents: "desc" } },
    take: Math.min(Math.max(input.limit ?? 10, 1), 100),
  });
  return rows.map((r) => ({
    name: r.nameSnapshot,
    quantity: r._sum.quantity ?? 0,
    revenueCents: r._sum.lineTotalCents ?? 0,
  }));
}

export async function categorySales(prisma: PrismaClient, input: { from?: string; to?: string }) {
  const { from, to } = parseRange(input);
  const items = await prisma.menuItem.findMany({
    include: {
      category: true,
      orderItems: {
        where: { order: { status: { in: REVENUE_STATUSES }, paidAt: { gte: from, lte: to } } },
      },
    },
  });
  const map = new Map<string, number>();
  for (const mi of items) {
    const rev = mi.orderItems.reduce((s, oi) => s + oi.lineTotalCents, 0);
    if (rev === 0) continue;
    map.set(mi.category.name, (map.get(mi.category.name) ?? 0) + rev);
  }
  return [...map.entries()]
    .map(([category, revenueCents]) => ({ category, revenueCents }))
    .sort((a, b) => b.revenueCents - a.revenueCents);
}

export async function paymentMix(prisma: PrismaClient, input: { from?: string; to?: string }) {
  const { from, to } = parseRange(input);
  const payments = await prisma.payment.findMany({
    where: { createdAt: { gte: from, lte: to }, status: { in: [...REVENUE_STATUSES, "REFUNDED"] } },
    select: { method: true, status: true, amountCents: true },
  });
  const key = (m: string, s: string) => `${m}:${s}`;
  const map = new Map<string, number>();
  for (const p of payments)
    map.set(key(p.method, p.status), (map.get(key(p.method, p.status)) ?? 0) + p.amountCents);
  return [...map.entries()].map(([k, amountCents]) => {
    const [method, status] = k.split(":");
    return { method, status, amountCents };
  });
}

export async function cancellationsAndRefunds(
  prisma: PrismaClient,
  input: { from?: string; to?: string },
) {
  const { from, to } = parseRange(input);
  const cancelled = await prisma.order.count({
    where: { status: "CANCELLED", updatedAt: { gte: from, lte: to } },
  });
  const refunded = await prisma.order.findMany({
    where: { status: "REFUNDED", updatedAt: { gte: from, lte: to } },
    select: { id: true, totalCents: true, updatedAt: true },
  });
  return {
    cancelledCount: cancelled,
    refundCount: refunded.length,
    refundTotalCents: refunded.reduce((s, o) => s + o.totalCents, 0),
  };
}

export async function recentOrders(prisma: PrismaClient, limit = 10) {
  const take = Math.min(50, Math.max(1, Math.floor(limit)));
  return prisma.order.findMany({
    orderBy: { createdAt: "desc" },
    take,
    select: {
      id: true,
      status: true,
      totalCents: true,
      paidAt: true,
      createdAt: true,
    },
  });
}
