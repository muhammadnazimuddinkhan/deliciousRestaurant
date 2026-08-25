import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { makeDb } from "../helpers/db";
import * as menu from "../../server/services/menu.service";
import * as ord from "../../server/services/order.service";

let db: Awaited<ReturnType<typeof makeDb>>;
beforeEach(async () => {
  db = await makeDb();
});
afterEach(async () => {
  await db.cleanup();
});

let seq = 0;

async function seededItem(name = "Burger", priceCents = 450) {
  seq += 1;
  const unique = `${name} ${seq}`;
  const cat = await menu.createCategory(db.prisma, { name: `Cat ${unique}` });
  return menu.createMenuItem(db.prisma, { categoryId: cat.id, name: unique, priceCents });
}

async function confirmedUnpaidOrder() {
  const item = await seededItem();
  const order = await ord.createOrder(db.prisma);
  await ord.addItem(db.prisma, order.id, item.id, 2);
  return ord.confirmOrder(db.prisma, order.id);
}

describe("editing window (FR-012): pending AND preparing orders are editable", () => {
  it("accepts addItem/removeItem on a CONFIRMED order with no captured payments", async () => {
    const extra = await seededItem("Fries", 200);
    const order = await confirmedUnpaidOrder();
    const updated = (await ord.addItem(db.prisma, order.id, extra.id, 1)) as typeof order;
    expect(updated.orderItems).toHaveLength(2);
    expect(updated.subtotalCents).toBe(450 * 2 + 200);
  });

  it("still blocks edits once the order is PAID", async () => {
    const item = await seededItem("Roll", 300);
    const order = await ord.createOrder(db.prisma);
    const withItem = (await ord.addItem(db.prisma, order.id, item.id, 1)) as typeof order;
    await ord.confirmOrder(db.prisma, order.id);
    await ord.setDiscountAndTax(
      db.prisma,
      order.id,
      { taxRateBps: 0 },
      { userId: 1, role: "ADMIN" },
    );
    await db.prisma.payment.create({
      data: {
        orderId: order.id,
        method: "CASH",
        amountCents: withItem.totalCents,
        status: "PAID",
      },
    });
    await db.prisma.order.update({ where: { id: order.id }, data: { status: "PAID" } });

    await expect(ord.addItem(db.prisma, order.id, item.id, 1)).rejects.toThrow(
      /no longer be edited/i,
    );
    await expect(ord.removeItem(db.prisma, order.id, withItem.orderItems[0]!.id)).rejects.toThrow(
      /no longer be edited/i,
    );
  });

  it("blocks content edits on COMPLETED, CANCELLED and REFUNDED orders", async () => {
    for (const status of ["COMPLETED", "CANCELLED", "REFUNDED"]) {
      const order = await confirmedUnpaidOrder();
      await db.prisma.order.update({ where: { id: order.id }, data: { status } });
      const item = await seededItem(`${status} Item`, 100);
      await expect(ord.addItem(db.prisma, order.id, item.id, 1)).rejects.toThrow(
        /no longer be edited/i,
      );
    }
  });

  it("keeps DRAFT orders editable as before", async () => {
    const item = await seededItem();
    const order = await ord.createOrder(db.prisma);
    await ord.addItem(db.prisma, order.id, item.id, 1);
    expect(order.status).toBe("DRAFT");
  });
});

describe("order.setQuantity", () => {
  it("changes quantity and recomputes totals through the existing path", async () => {
    const order = await confirmedUnpaidOrder();
    const lineId = (await db.prisma.orderItem.findFirstOrThrow({ where: { orderId: order.id } }))
      .id;
    const updated = await ord.setQuantity(db.prisma, order.id, lineId, 5, {});
    expect(updated.orderItems.find((li) => li.id === lineId)!.quantity).toBe(5);
    expect(updated.subtotalCents).toBe(450 * 5);
    expect(updated.totalCents).toBe(450 * 5);
  });

  it("validates quantity bounds like addItem", async () => {
    const order = await confirmedUnpaidOrder();
    const lineId = (await db.prisma.orderItem.findFirstOrThrow({ where: { orderId: order.id } }))
      .id;
    await expect(ord.setQuantity(db.prisma, order.id, lineId, 0, {})).rejects.toThrow(
      /between 1 and 500/,
    );
    await expect(ord.setQuantity(db.prisma, order.id, lineId, 501, {})).rejects.toThrow(
      /between 1 and 500/,
    );
  });

  it("refuses lines that belong to another order", async () => {
    const orderA = await confirmedUnpaidOrder();
    const orderB = await confirmedUnpaidOrder();
    const lineB = (await db.prisma.orderItem.findFirstOrThrow({ where: { orderId: orderB.id } }))
      .id;
    await expect(ord.setQuantity(db.prisma, orderA.id, lineB, 2, {})).rejects.toThrow(/not found/i);
  });
});

describe("stale-edit guard (expectedUpdatedAt)", () => {
  it("rejects setCustomerInfo when updatedAt does not match", async () => {
    const order = await confirmedUnpaidOrder();
    const stale = new Date(order.updatedAt.getTime() - 60_000).toISOString();
    await expect(
      ord.setCustomerInfo(
        db.prisma,
        order.id,
        { customerName: "Ali" },
        { expectedUpdatedAt: stale },
      ),
    ).rejects.toThrow(/modified elsewhere/i);
  });

  it("accepts mutations when expectedUpdatedAt matches", async () => {
    const order = await confirmedUnpaidOrder();
    const updated = await ord.setCustomerInfo(
      db.prisma,
      order.id,
      { customerName: "Ali" },
      { expectedUpdatedAt: order.updatedAt.toISOString() },
    );
    expect(updated.customerName).toBe("Ali");
  });
});

describe("order.setCustomerInfo", () => {
  it("sets, updates and clears labels with trimming", async () => {
    const order = await confirmedUnpaidOrder();
    let updated = await ord.setCustomerInfo(
      db.prisma,
      order.id,
      { customerName: "  Ali Khan ", tableLabel: " T4 " },
      {},
    );
    expect(updated.customerName).toBe("Ali Khan");
    expect(updated.tableLabel).toBe("T4");

    updated = await ord.setCustomerInfo(db.prisma, order.id, { tableLabel: "" }, {});
    expect(updated.tableLabel).toBeNull();
    expect(updated.customerName).toBe("Ali Khan");
  });

  it("validates length bounds", async () => {
    const order = await confirmedUnpaidOrder();
    await expect(
      ord.setCustomerInfo(db.prisma, order.id, { customerName: "x".repeat(61) }, {}),
    ).rejects.toThrow(/60 characters or fewer/);
    await expect(
      ord.setCustomerInfo(db.prisma, order.id, { tableLabel: "y".repeat(61) }, {}),
    ).rejects.toThrow(/60 characters or fewer/);
  });

  it("requires at least one field", async () => {
    const order = await confirmedUnpaidOrder();
    await expect(ord.setCustomerInfo(db.prisma, order.id, {}, {})).rejects.toThrow(
      /nothing to update/i,
    );
  });

  it("is blocked on terminal statuses", async () => {
    const order = await confirmedUnpaidOrder();
    await db.prisma.order.update({ where: { id: order.id }, data: { status: "CANCELLED" } });
    await expect(
      ord.setCustomerInfo(db.prisma, order.id, { customerName: "Ali" }, {}),
    ).rejects.toThrow(/no longer be edited/i);
  });
});

describe("audit trail for new mutations", () => {
  it("records audit events for setQuantity and setCustomerInfo", async () => {
    const order = await confirmedUnpaidOrder();
    const lineId = (await db.prisma.orderItem.findFirstOrThrow({ where: { orderId: order.id } }))
      .id;
    await ord.setQuantity(db.prisma, order.id, lineId, 3, {});
    await ord.setCustomerInfo(db.prisma, order.id, { customerName: "Ali" }, { userId: 9 });

    const events = await db.prisma.auditEvent.findMany({
      where: { entityType: "Order", entityId: order.id },
    });
    const actions = events.map((e) => e.action).sort();
    expect(actions).toEqual(["order.setCustomerInfo", "order.setQuantity"]);
  });
});

describe("cancel preserves history (US5)", () => {
  it("keeps items/payments intact and records an audit event on cancel", async () => {
    const order = await confirmedUnpaidOrder();
    const before = await db.prisma.orderItem.findMany({ where: { orderId: order.id } });
    await ord.cancelOrder(db.prisma, order.id, { userId: 9 });

    const after = await db.prisma.orderItem.findMany({ where: { orderId: order.id } });
    expect(after).toHaveLength(before.length);
    expect(after.map((li) => li.lineTotalCents).sort()).toEqual(
      before.map((li) => li.lineTotalCents).sort(),
    );

    const stored = await db.prisma.order.findUniqueOrThrow({ where: { id: order.id } });
    expect(stored.status).toBe("CANCELLED");
    expect(stored.totalCents).toBe(order.totalCents);

    const audit = await db.prisma.auditEvent.findFirst({
      where: { action: "order.cancel", entityType: "Order", entityId: order.id },
    });
    expect(audit).toBeTruthy();
    expect(audit!.userId).toBe(9);
  });

  it("rejects further edits after cancellation", async () => {
    const order = await confirmedUnpaidOrder();
    await ord.cancelOrder(db.prisma, order.id, { userId: 1 });
    const item = await seededItem("Post Cancel", 100);
    await expect(ord.addItem(db.prisma, order.id, item.id, 1)).rejects.toThrow(
      /no longer be edited/i,
    );
  });
});

describe("completed orders are read-only (US6)", () => {
  const TERMINAL = ["PAID", "COMPLETED", "CANCELLED", "REFUNDED"];

  it("every content mutation and cancel is rejected on terminal statuses", async () => {
    for (const status of TERMINAL) {
      const order = await confirmedUnpaidOrder();
      const lineId = (await db.prisma.orderItem.findFirstOrThrow({ where: { orderId: order.id } }))
        .id;
      await db.prisma.order.update({ where: { id: order.id }, data: { status } });

      await expect(ord.setQuantity(db.prisma, order.id, lineId, 2, {})).rejects.toThrow(
        /no longer be edited/i,
      );
      await expect(
        ord.setCustomerInfo(db.prisma, order.id, { customerName: "X" }, {}),
      ).rejects.toThrow(/no longer be edited/i);
      await expect(ord.cancelOrder(db.prisma, order.id, { userId: 1 })).rejects.toThrow();
    }
  });

  it("keeps completed order data byte-identical after a rejected mutation", async () => {
    const order = await confirmedUnpaidOrder();
    await db.prisma.order.update({ where: { id: order.id }, data: { status: "COMPLETED" } });
    const snapshot = await db.prisma.order.findUniqueOrThrow({
      where: { id: order.id },
      include: { orderItems: true },
    });
    const item = await seededItem("Never Added", 100);
    await expect(ord.addItem(db.prisma, order.id, item.id, 1)).rejects.toThrow();
    const again = await db.prisma.order.findUniqueOrThrow({
      where: { id: order.id },
      include: { orderItems: true },
    });
    expect(again.orderItems).toHaveLength(snapshot.orderItems.length);
    expect(again.totalCents).toBe(snapshot.totalCents);
  });
});
