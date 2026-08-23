import type { PrismaClient } from "@prisma/client";
import { expectedError } from "../lib/errors";
import { recordAudit } from "./audit.service";

export async function openDrawer(prisma: PrismaClient, openingFloatCents: number, userId: number) {
  if (!Number.isInteger(openingFloatCents) || openingFloatCents < 0) {
    throw expectedError("Opening float must be a non-negative amount.");
  }
  const open = await prisma.cashDrawerSession.findFirst({ where: { status: "OPEN" } });
  if (open) throw expectedError("A cash drawer session is already open. Close it first.");
  const s = await prisma.cashDrawerSession.create({
    data: { status: "OPEN", openingFloatCents, openedByUserId: userId },
  });
  await recordAudit(prisma, {
    userId,
    action: "drawer.open",
    entityType: "CashDrawerSession",
    entityId: s.id,
  });
  return s;
}

export async function currentDrawer(prisma: PrismaClient) {
  const s = await prisma.cashDrawerSession.findFirst({
    where: { status: "OPEN" },
    orderBy: { openedAt: "desc" },
  });
  if (!s) return null;
  const start = s.openedAt;
  const agg = await prisma.payment.aggregate({
    _sum: { amountCents: true },
    where: { method: "CASH", status: "PAID", createdAt: { gte: start } },
  });
  const refunds = await prisma.payment.aggregate({
    _sum: { amountCents: true },
    where: { method: "CASH", status: "REFUNDED", refundedAt: { gte: start } },
  });
  const expectedCash =
    s.openingFloatCents + (agg._sum.amountCents ?? 0) - (refunds._sum.amountCents ?? 0);
  return { ...s, expectedCashCents: expectedCash };
}

export async function closeDrawer(
  prisma: PrismaClient,
  countedCashCents: number,
  userId: number,
  actorRole: string,
) {
  if (actorRole !== "MANAGER" && actorRole !== "ADMIN") {
    throw expectedError("Only managers may close the cash drawer.");
  }
  if (!Number.isInteger(countedCashCents) || countedCashCents < 0) {
    throw expectedError("Counted cash must be a non-negative amount.");
  }
  return prisma
    .$transaction(async (tx) => {
      const s = await tx.cashDrawerSession.findFirst({
        where: { status: "OPEN" },
        orderBy: { openedAt: "desc" },
      });
      if (!s) throw expectedError("No open cash drawer session.");
      const payments = await tx.payment.aggregate({
        _sum: { amountCents: true },
        where: { method: "CASH", status: "PAID", createdAt: { gte: s.openedAt } },
      });
      const refunds = await tx.payment.aggregate({
        _sum: { amountCents: true },
        where: { method: "CASH", status: "REFUNDED", refundedAt: { gte: s.openedAt } },
      });
      const expected =
        s.openingFloatCents + (payments._sum.amountCents ?? 0) - (refunds._sum.amountCents ?? 0);
      const closed = await tx.cashDrawerSession.update({
        where: { id: s.id },
        data: {
          status: "CLOSED",
          closedAt: new Date(),
          countedCashCents,
          expectedCashCents: expected,
          varianceCents: countedCashCents - expected,
          closedByUserId: userId,
        },
      });
      return closed;
    })
    .then(async (closed) => {
      await recordAudit(prisma, {
        userId,
        action: "drawer.close",
        entityType: "CashDrawerSession",
        entityId: closed.id,
        detail: `variance=${closed.varianceCents}`,
      });
      return closed;
    });
}

export async function drawerHistory(prisma: PrismaClient, limit = 20) {
  return prisma.cashDrawerSession.findMany({ orderBy: { openedAt: "desc" }, take: limit });
}
