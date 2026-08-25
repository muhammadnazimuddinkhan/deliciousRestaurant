import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { makeDb } from "../helpers/db";
import * as menu from "../../server/services/menu.service";
import * as ord from "../../server/services/order.service";
import { buildSnapshot, diffForRestore } from "../../src/renderer/lib/posEditSession";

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

describe("005 US2 - edit session save semantics", () => {
  it("an edit sequence mutates the SAME order row — identity preserved, no duplicates", async () => {
    const fries = await seededItem("Fries", 200);
    const order = await confirmedUnpaidOrder();

    const before = await db.prisma.order.count();

    const afterAdd = await ord.addItem(db.prisma, order.id, fries.id, 1);
    const lineId = afterAdd.orderItems.find((li) => li.menuItemId === fries.id)!.id;
    const afterQty = await ord.setQuantity(db.prisma, order.id, lineId, 3, {});
    await ord.setCustomerInfo(
      db.prisma,
      order.id,
      { customerName: "Ali Khan", tableLabel: "T4" },
      {},
    );
    const final = await ord.removeItem(db.prisma, order.id, afterQty.orderItems[0]!.id);

    expect(final.id).toBe(order.id);
    const after = await db.prisma.order.count();
    expect(after).toBe(before); // zero duplicate orders created

    // Totals come exclusively from the server-side recompute path.
    const stored = await db.prisma.order.findUniqueOrThrow({
      where: { id: order.id },
      include: { orderItems: true },
    });
    const expectedSubtotal = stored.orderItems.reduce((s, li) => s + li.lineTotalCents, 0);
    expect(stored.subtotalCents).toBe(expectedSubtotal);
    expect(stored.totalCents).toBe(expectedSubtotal);
    expect(stored.customerName).toBe("Ali Khan");
    expect(stored.tableLabel).toBe("T4");
    // One biryani line removed; fries re-quantified to 3.
    expect(stored.totalCents).toBe(200 * 3);
  });

  it("updatedAt advances on every mutation so expectedUpdatedAt guards work", async () => {
    const extra = await seededItem("Cola", 120);
    const order = await confirmedUnpaidOrder();
    const t0 = new Date(order.updatedAt).getTime();

    const afterAdd = await ord.addItem(db.prisma, order.id, extra.id, 1);
    const t1 = new Date(afterAdd.updatedAt).getTime();
    expect(t1).not.toBe(t0);

    // A client holding the pre-mutation timestamp is rejected...
    await expect(
      ord.setQuantity(db.prisma, order.id, afterAdd.orderItems[0]!.id, 5, {
        expectedUpdatedAt: order.updatedAt,
      }),
    ).rejects.toThrow(/modified elsewhere/i);

    // ...while the fresh timestamp succeeds.
    const ok = await ord.setQuantity(db.prisma, order.id, afterAdd.orderItems[0]!.id, 5, {
      expectedUpdatedAt: afterAdd.updatedAt,
    });
    expect(ok.orderItems[0]!.quantity).toBe(5);
  });

  it("a session opened on an order paid elsewhere fails closed on next mutation", async () => {
    const item = await seededItem("Roll", 300);
    const order = await confirmedUnpaidOrder();
    const total = (await db.prisma.order.findUniqueOrThrow({ where: { id: order.id } })).totalCents;
    await db.prisma.payment.create({
      data: { orderId: order.id, method: "CARD", amountCents: total, status: "PAID" },
    });
    await db.prisma.order.update({ where: { id: order.id }, data: { status: "PAID" } });

    await expect(ord.addItem(db.prisma, order.id, item.id, 1)).rejects.toThrow(
      /no longer be edited/i,
    );
  });
});

describe("005 US3 - discard restores the stored order via replayed restore ops", () => {
  function toComparable(o: {
    orderItems: { menuItemId: number; unitPriceCents: number; quantity: number }[];
    customerName: string | null;
    tableLabel: string | null;
  }) {
    const groups = new Map<string, number>();
    for (const li of o.orderItems) {
      const key = `${li.menuItemId}:${li.unitPriceCents}`;
      groups.set(key, (groups.get(key) ?? 0) + li.quantity);
    }
    return {
      items: [...groups.entries()].sort().map(([key, quantity]) => {
        const [menuItemId, unitPriceCents] = key.split(":").map(Number);
        return { menuItemId, unitPriceCents, quantity };
      }),
      customerName: o.customerName,
      tableLabel: o.tableLabel,
    };
  }

  async function executeRestoreOps(orderId: number, ops: ReturnType<typeof diffForRestore>) {
    let latest = await ord.getOrder(db.prisma, orderId);
    for (const op of ops) {
      if (op.kind === "setQuantity") {
        latest = await ord.setQuantity(db.prisma, orderId, op.orderItemId, op.quantity, {});
      } else if (op.kind === "removeItem") {
        latest = await ord.removeItem(db.prisma, orderId, op.orderItemId);
      } else if (op.kind === "addItem") {
        latest = await ord.addItem(db.prisma, orderId, op.menuItemId, op.quantity);
      } else {
        latest = await ord.setCustomerInfo(
          db.prisma,
          orderId,
          { customerName: op.customerName ?? "", tableLabel: op.tableLabel ?? "" },
          {},
        );
      }
    }
    return latest;
  }

  it("load → mutate → discard lands the stored row exactly back on the snapshot", async () => {
    const burger = await seededItem("Burger", 450);
    const fries = await seededItem("Fries", 200);

    // Stored order at session start: 1×burger, 2×fries, Ali/T4.
    const order = await ord.createOrder(db.prisma);
    await ord.addItem(db.prisma, order.id, burger.id, 1);
    await ord.addItem(db.prisma, order.id, fries.id, 2);
    await ord.confirmOrder(db.prisma, order.id);
    const opened = await ord.setCustomerInfo(
      db.prisma,
      order.id,
      { customerName: "Ali", tableLabel: "T4" },
      {},
    );
    const snapshot = buildSnapshot({
      orderItems: opened.orderItems,
      customerName: opened.customerName,
      tableLabel: opened.tableLabel,
    });

    // Cashier: removes the fries group, adds a new item, bumps burger qty ×3,
    // and rewrites details.
    const cola = await seededItem("Cola", 120);
    const friesLineId = opened.orderItems.find((li) => li.menuItemId === fries.id)!.id;
    await ord.removeItem(db.prisma, order.id, friesLineId);
    await ord.addItem(db.prisma, order.id, cola.id, 1);
    const burgerLineId = opened.orderItems.find((li) => li.menuItemId === burger.id)!.id;
    await ord.setQuantity(db.prisma, order.id, burgerLineId, 3, {});
    await ord.setCustomerInfo(db.prisma, order.id, { customerName: "Bo", tableLabel: "T9" }, {});

    const mutated = await ord.getOrder(db.prisma, order.id);
    expect(mutated.totalCents).not.toBe(opened.totalCents); // sanity: edits landed

    // Discard: pure diff → replayed through the SAME update services.
    const ops = diffForRestore(
      {
        orderItems: mutated.orderItems,
        customerName: mutated.customerName,
        tableLabel: mutated.tableLabel,
      },
      snapshot,
    );
    await executeRestoreOps(order.id, ops);

    const restored = await ord.getOrder(db.prisma, order.id);
    expect(toComparable(restored)).toEqual({
      items: [...snapshot.items].sort((a, b) =>
        `${a.menuItemId}:${a.unitPriceCents}`.localeCompare(`${b.menuItemId}:${b.unitPriceCents}`),
      ),
      customerName: snapshot.customerName,
      tableLabel: snapshot.tableLabel,
    });
    expect(restored.id).toBe(order.id);
    const ordersInDb = await db.prisma.order.count();
    expect(ordersInDb).toBe(1); // restore never creates a new order
  });

  it("emptying the cart then discarding rebuilds every line and detail", async () => {
    const burger = await seededItem("Burger", 450);
    const order = await ord.createOrder(db.prisma);
    await ord.addItem(db.prisma, order.id, burger.id, 2);
    await ord.confirmOrder(db.prisma, order.id);
    const opened = await ord.setCustomerInfo(db.prisma, order.id, { customerName: "Zara" }, {});
    const snapshot = buildSnapshot({
      orderItems: opened.orderItems,
      customerName: opened.customerName,
      tableLabel: opened.tableLabel,
    });

    for (const li of opened.orderItems) {
      await ord.removeItem(db.prisma, order.id, li.id);
    }
    await ord.setCustomerInfo(db.prisma, order.id, { customerName: "", tableLabel: "T2" }, {});

    const emptied = await ord.getOrder(db.prisma, order.id);
    const ops = diffForRestore(
      {
        orderItems: emptied.orderItems,
        customerName: emptied.customerName,
        tableLabel: emptied.tableLabel,
      },
      snapshot,
    );
    expect(ops.length).toBeGreaterThan(0);

    for (const op of ops) {
      if (op.kind === "addItem") {
        await ord.addItem(db.prisma, order.id, op.menuItemId, op.quantity);
      } else if (op.kind === "setQuantity") {
        await ord.setQuantity(db.prisma, order.id, op.orderItemId, op.quantity, {});
      } else if (op.kind === "removeItem") {
        await ord.removeItem(db.prisma, order.id, op.orderItemId);
      } else {
        await ord.setCustomerInfo(
          db.prisma,
          order.id,
          { customerName: op.customerName ?? "", tableLabel: op.tableLabel ?? "" },
          {},
        );
      }
    }

    const restored = await ord.getOrder(db.prisma, order.id);
    expect(toComparable(restored)).toEqual({
      items: [...snapshot.items].sort((a, b) =>
        `${a.menuItemId}:${a.unitPriceCents}`.localeCompare(`${b.menuItemId}:${b.unitPriceCents}`),
      ),
      customerName: snapshot.customerName,
      tableLabel: snapshot.tableLabel,
    });
  });
});
