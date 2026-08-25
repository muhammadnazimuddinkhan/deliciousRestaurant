export interface SessionLine {
  id: number;
  menuItemId: number;
  unitPriceCents: number;
  quantity: number;
}

export interface OrderLike {
  orderItems: SessionLine[];
  customerName?: string | null;
  tableLabel?: string | null;
}

export interface SnapshotGroup {
  menuItemId: number;
  unitPriceCents: number;
  quantity: number;
}

export interface SessionSnapshot {
  items: SnapshotGroup[];
  customerName: string | null;
  tableLabel: string | null;
}

export type RestoreOp =
  | { kind: "setQuantity"; orderItemId: number; quantity: number }
  | { kind: "removeItem"; orderItemId: number }
  | { kind: "addItem"; menuItemId: number; quantity: number }
  | { kind: "setCustomerInfo"; customerName: string | null; tableLabel: string | null };

interface CurrentGroup {
  menuItemId: number;
  unitPriceCents: number;
  quantity: number;
  lineIds: number[];
}

function groupKey(menuItemId: number, unitPriceCents: number): string {
  return `${menuItemId}:${unitPriceCents}`;
}

function groupCurrent(order: OrderLike): Map<string, CurrentGroup> {
  const map = new Map<string, CurrentGroup>();
  for (const li of order.orderItems) {
    const key = groupKey(li.menuItemId, li.unitPriceCents);
    const g = map.get(key);
    if (g) {
      g.quantity += li.quantity;
      g.lineIds.push(li.id);
    } else {
      map.set(key, {
        menuItemId: li.menuItemId,
        unitPriceCents: li.unitPriceCents,
        quantity: li.quantity,
        lineIds: [li.id],
      });
    }
  }
  return map;
}

export function buildSnapshot(order: OrderLike): SessionSnapshot {
  const groups = groupCurrent(order).values();
  return {
    items: [...groups].map(({ menuItemId, unitPriceCents, quantity }) => ({
      menuItemId,
      unitPriceCents,
      quantity,
    })),
    customerName: order.customerName ?? null,
    tableLabel: order.tableLabel ?? null,
  };
}

export function isDirty(current: OrderLike, snapshot: SessionSnapshot): boolean {
  const currentGroups = groupCurrent(current);
  if (currentGroups.size !== snapshot.items.length) return true;
  for (const snap of snapshot.items) {
    const g = currentGroups.get(groupKey(snap.menuItemId, snap.unitPriceCents));
    if (!g || g.quantity !== snap.quantity) return true;
  }
  return (
    (current.customerName ?? null) !== snapshot.customerName ||
    (current.tableLabel ?? null) !== snapshot.tableLabel
  );
}

export function diffForRestore(current: OrderLike, snapshot: SessionSnapshot): RestoreOp[] {
  const ops: RestoreOp[] = [];
  const currentGroups = groupCurrent(current);

  // Pass 1 — reconcile snapshot groups that still exist in the cart:
  // shed whole trailing lines greedily, then trim the earliest survivor.
  const additions: Extract<RestoreOp, { kind: "addItem" }>[] = [];
  for (const snap of snapshot.items) {
    const g = currentGroups.get(groupKey(snap.menuItemId, snap.unitPriceCents));
    if (!g) {
      additions.push({ kind: "addItem", menuItemId: snap.menuItemId, quantity: snap.quantity });
      continue;
    }
    if (g.quantity === snap.quantity) continue;
    let total = g.quantity;
    const removed = new Set<number>();
    for (const id of [...g.lineIds].reverse()) {
      const line = current.orderItems.find((li) => li.id === id);
      if (!line || total - line.quantity < snap.quantity) continue;
      ops.push({ kind: "removeItem", orderItemId: id });
      removed.add(id);
      total -= line.quantity;
    }
    if (total > snap.quantity) {
      const survivorId = g.lineIds.find((id) => !removed.has(id));
      const survivor =
        survivorId !== undefined
          ? current.orderItems.find((li) => li.id === survivorId)
          : undefined;
      if (survivor) {
        ops.push({
          kind: "setQuantity",
          orderItemId: survivor.id,
          quantity: survivor.quantity - (total - snap.quantity),
        });
      }
    } else if (total < snap.quantity) {
      additions.push({
        kind: "addItem",
        menuItemId: snap.menuItemId,
        quantity: snap.quantity - total,
      });
    }
  }

  // Pass 2 — remove groups that were added during the session.
  const snapshotKeys = new Set(snapshot.items.map((s) => groupKey(s.menuItemId, s.unitPriceCents)));
  for (const g of currentGroups.values()) {
    if (snapshotKeys.has(groupKey(g.menuItemId, g.unitPriceCents))) continue;
    for (const id of g.lineIds) ops.push({ kind: "removeItem", orderItemId: id });
  }

  // Pass 3 — re-add deleted/shortfall groups (ids captured above stay valid).
  ops.push(...additions);

  // Pass 4 — revert customer/table drift.
  if (
    (current.customerName ?? null) !== snapshot.customerName ||
    (current.tableLabel ?? null) !== snapshot.tableLabel
  ) {
    ops.push({
      kind: "setCustomerInfo",
      customerName: snapshot.customerName,
      tableLabel: snapshot.tableLabel,
    });
  }

  return ops;
}
