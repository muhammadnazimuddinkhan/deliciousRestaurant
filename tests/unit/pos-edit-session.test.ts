import { describe, expect, it } from "vitest";
import {
  buildSnapshot,
  diffForRestore,
  isDirty,
  type OrderLike,
} from "../../src/renderer/lib/posEditSession";

function line(
  id: number,
  menuItemId: number,
  unitPriceCents: number,
  quantity: number,
): OrderLike["orderItems"][number] {
  return { id, menuItemId, unitPriceCents, quantity };
}

function order(
  items: OrderLike["orderItems"],
  customerName: string | null = null,
  tableLabel: string | null = null,
): OrderLike {
  return { orderItems: items, customerName, tableLabel };
}

const BURGER = 101;
const FRIES = 102;

describe("buildSnapshot", () => {
  it("groups lines by menuItem+unitPrice and captures customer/table", () => {
    const o = order(
      [line(1, BURGER, 500, 1), line(2, FRIES, 200, 2), line(3, FRIES, 200, 1)],
      "Ali",
      "T4",
    );
    expect(buildSnapshot(o)).toEqual({
      items: [
        { menuItemId: BURGER, unitPriceCents: 500, quantity: 1 },
        { menuItemId: FRIES, unitPriceCents: 200, quantity: 3 },
      ],
      customerName: "Ali",
      tableLabel: "T4",
    });
  });

  it("normalizes missing customer/table to null and handles empty cart", () => {
    expect(buildSnapshot(order([]))).toEqual({
      items: [],
      customerName: null,
      tableLabel: null,
    });
  });

  it("keeps same menu item at different prices as separate groups", () => {
    const snap = buildSnapshot(order([line(1, BURGER, 500, 1), line(2, BURGER, 450, 2)]));
    expect(snap.items).toHaveLength(2);
  });
});

describe("isDirty", () => {
  const snapshot = buildSnapshot(order([line(1, BURGER, 500, 2)], "Ali", "T4"));

  it("is clean when current matches snapshot exactly (any physical split)", () => {
    expect(isDirty(order([line(9, BURGER, 500, 2)], "Ali", "T4"), snapshot)).toBe(false);
  });

  it("detects quantity drift", () => {
    expect(isDirty(order([line(1, BURGER, 500, 3)], "Ali", "T4"), snapshot)).toBe(true);
  });

  it("detects removed group", () => {
    expect(isDirty(order([], "Ali", "T4"), snapshot)).toBe(true);
  });

  it("detects added group", () => {
    expect(
      isDirty(order([line(1, BURGER, 500, 2), line(2, FRIES, 200, 1)], "Ali", "T4"), snapshot),
    ).toBe(true);
  });

  it("detects customer name drift including cleared value", () => {
    expect(isDirty(order([line(1, BURGER, 500, 2)], "Ayesha", "T4"), snapshot)).toBe(true);
    expect(isDirty(order([line(1, BURGER, 500, 2)], null, "T4"), snapshot)).toBe(true);
  });

  it("detects table label drift", () => {
    expect(isDirty(order([line(1, BURGER, 500, 2)], "Ali", "T7"), snapshot)).toBe(true);
  });
});

describe("diffForRestore", () => {
  it("returns empty ops for a clean session", () => {
    const o = order([line(1, BURGER, 500, 2)], "Ali", "T4");
    expect(diffForRestore(o, buildSnapshot(o))).toEqual([]);
  });

  it("restores an increased quantity via setQuantity down", () => {
    const snapshot = buildSnapshot(order([line(1, BURGER, 500, 2)]));
    const ops = diffForRestore(order([line(1, BURGER, 500, 5)]), snapshot);
    expect(ops).toEqual([{ kind: "setQuantity", orderItemId: 1, quantity: 2 }]);
  });

  it("removes entirely-new groups", () => {
    const snapshot = buildSnapshot(order([line(1, BURGER, 500, 1)]));
    const ops = diffForRestore(order([line(1, BURGER, 500, 1), line(2, FRIES, 200, 3)]), snapshot);
    expect(ops).toEqual([{ kind: "removeItem", orderItemId: 2 }]);
  });

  it("re-adds a deleted group via addItem", () => {
    const snapshot = buildSnapshot(order([line(1, BURGER, 500, 2), line(2, FRIES, 200, 3)]));
    const ops = diffForRestore(order([line(1, BURGER, 500, 2)]), snapshot);
    expect(ops).toEqual([{ kind: "addItem", menuItemId: FRIES, quantity: 3 }]);
  });

  it("sheds surplus by removing a whole trailing line", () => {
    // Snapshot: 3 fries; now 5 fries spread across two physical lines (2+3).
    // Dropping the earlier line lands exactly on 3 — no re-quantify needed.
    const snapshot = buildSnapshot(order([line(1, FRIES, 200, 3)]));
    const ops = diffForRestore(order([line(1, FRIES, 200, 2), line(2, FRIES, 200, 3)]), snapshot);
    expect(ops).toEqual([{ kind: "removeItem", orderItemId: 1 }]);
  });

  it("tops up a partially-reduced group via addItem", () => {
    const snapshot = buildSnapshot(order([line(1, BURGER, 500, 4)]));
    const ops = diffForRestore(order([line(1, BURGER, 500, 1)]), snapshot);
    expect(ops).toEqual([{ kind: "addItem", menuItemId: BURGER, quantity: 3 }]);
  });

  it("emits setQuantity ops before addItem ops so captured ids stay valid", () => {
    const snapshot = buildSnapshot(order([line(1, BURGER, 500, 2), line(2, FRIES, 200, 1)]));
    const ops = diffForRestore(order([line(3, BURGER, 500, 4), line(4, BURGER, 500, 1)]), snapshot);
    const kinds = ops.map((op) => op.kind);
    expect(kinds.indexOf("setQuantity")).toBeLessThan(kinds.indexOf("addItem"));
    expect(ops.filter((op) => op.kind === "removeItem")).toEqual([
      { kind: "removeItem", orderItemId: 4 },
    ]);
    expect(ops).toContainEqual({ kind: "setQuantity", orderItemId: 3, quantity: 2 });
    expect(ops).toContainEqual({ kind: "addItem", menuItemId: FRIES, quantity: 1 });
  });

  it("reverts customer and table drift with one setCustomerInfo op", () => {
    const snapshot = buildSnapshot(order([], "Ali", "T4"));
    const ops = diffForRestore(order([], "Bo", null), snapshot);
    expect(ops).toEqual([{ kind: "setCustomerInfo", customerName: "Ali", tableLabel: "T4" }]);
  });

  it("handles the empty-cart edge: everything re-added from snapshot", () => {
    const snapshot = buildSnapshot(order([line(1, BURGER, 500, 2)], "Ali", "T4"));
    const ops = diffForRestore(order([]), snapshot);
    expect(ops).toEqual([
      { kind: "addItem", menuItemId: BURGER, quantity: 2 },
      { kind: "setCustomerInfo", customerName: "Ali", tableLabel: "T4" },
    ]);
  });

  it("combines item and detail restoration in a single deterministic plan", () => {
    const snapshot = buildSnapshot(
      order([line(1, BURGER, 500, 1), line(2, FRIES, 200, 2)], "Ali", "T4"),
    );
    const current = order([line(9, BURGER, 500, 2), line(10, FRIES, 250, 2)], null, "T7");
    const ops = diffForRestore(current, snapshot);
    expect(ops).toEqual([
      { kind: "setQuantity", orderItemId: 9, quantity: 1 },
      { kind: "removeItem", orderItemId: 10 },
      { kind: "addItem", menuItemId: FRIES, quantity: 2 },
      { kind: "setCustomerInfo", customerName: "Ali", tableLabel: "T4" },
    ]);
  });
});
