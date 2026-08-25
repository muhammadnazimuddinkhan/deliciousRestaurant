# Contracts: Additive RPC Surface — 004-orders-management

**Date**: 2026-08-25

Transport context (unchanged): renderer → `window.api.invoke(name, payload, token)` → IPC `"rpc"` → registry dispatch → `{ ok, result }` / `{ ok:false, status, userMessage }`. **Zero new IPC channels; zero preload changes.** Existing operations keep their names, payloads, roles, and results byte-compatible except where a widening is explicitly specified below. Signatures are TypeScript-style; `Cents = number` (integer minor units); `Iso = string` (ISO-8601).

## New RPC operations

### `order.listDay`

```ts
roles: ALL_AUTHENTICATED; // mirrors kitchen.board's ALL access it replaces for staff
payload: {
} // day scope computed server-side: createdAt >= local midnight
result: {
  date: Iso; // the local business-day start covered
  orders: Array<{
    id: number; // rendered as order number "#<id>"
    status: string; // stored value verbatim: DRAFT|CONFIRMED|PAID|COMPLETED|CANCELLED|REFUNDED
    kitchenStatus: string | null;
    customerName: string | null;
    tableLabel: string | null;
    notes: string | null;
    subtotalCents: Cents;
    discountCents: Cents;
    discountReason: string | null;
    taxRateBps: number;
    taxCents: Cents;
    totalCents: Cents;
    createdAt: Iso;
    updatedAt: Iso;
    paidAt: Iso | null;
    orderItems: Array<{
      id: number;
      menuItemId: number;
      nameSnapshot: string;
      unitPriceCents: Cents;
      quantity: number;
      lineTotalCents: Cents;
    }>;
    payments: Array<{
      id: number;
      method: string;
      amountCents: Cents;
      status: string;
      tenderedCents: Cents | null;
      changeCents: Cents;
    }>;
  }>; // ordered createdAt desc
}
```

Read-only query over existing `Order` rows including `orderItems` + `payments`; money values returned verbatim — the renderer never recomputes them. Summary counts and search are derived client-side from this single array.

### `order.setQuantity`

```ts
roles: CASHIER_PLUS             // ADMIN | MANAGER | CASHIER
payload: {
  orderId: number
  orderItemId: number           // must belong to orderId
  quantity: number              // integer 1..500
  expectedUpdatedAt?: Iso       // optimistic-concurrency guard; omit = legacy behavior
}
result: Order                   // same shape as order.get result, post-recompute
errors:
  - "Order not found." / "Line item not found."
  - editing-window guard (see Widened operations)
  - "Quantity must be between 1 and 500."
  - stale guard: "Order was modified elsewhere. Reload the order and try again."
```

Updates one line's quantity and line total **inside a transaction**, then flows through the existing `recompute()` path so subtotal/tax/total derive from the one authoritative calculator. Emits AuditEvent (`action:"order.setQuantity"`).

### `order.setCustomerInfo`

```ts
roles: CASHIER_PLUS
payload: {
  orderId: number
  customerName?: string         // trimmed non-empty ≤ 60 chars when present
  tableLabel?: string           // trimmed non-empty ≤ 60 chars when present
  expectedUpdatedAt?: Iso
}
result: Order
errors:
  - editing-window guard / stale guard as above
  - validation error naming the offending field
```

Sets/clears (empty string clears) the optional customer/table labels while the order is editable. Emits AuditEvent (`action:"order.setCustomerInfo"`).

## Widened operations (behavior change is the feature)

### `order.addItem` / `order.removeItem`

```ts
roles: unchanged (CASHIER_PLUS)
payload: unchanged, plus optional expectedUpdatedAt?: Iso on both
guard: was  status === "DRAFT"
       now  status === "DRAFT" || (status === "CONFIRMED" && no Payment{status:"PAID"} rows)
errors: unchanged wording for still-blocked states ("Items can only be added/removed while
        the order has not been paid.") — PAID/COMPLETED/CANCELLED/REFUNDED stay hard-blocked
result: unchanged shape (post-recompute Order)
```

Discount/tax rules (`order.setDiscountTax`), confirm/cancel rules, payment/refund rules: **untouched**.

## Audit events (new)

| action                   | entityType | entityId | detail                           |
| ------------------------ | ---------- | -------- | -------------------------------- |
| `order.setQuantity`      | Order      | orderId  | `#<lineId> qty <old>→<new>`      |
| `order.setCustomerInfo`  | Order      | orderId  | fields changed summary           |
| `order.cancel` _(added)_ | Order      | orderId  | existing cancel now also audited |

Uses the existing `recordAudit` helper; no new audit infrastructure.

## Unchanged surface (reference)

All of the following remain exactly as audited in 003's contracts and must pass existing integration tests unmodified (except the two lockstep-pinned files called out in plan.md): `auth.*`; `menu.*`; `inventory.*`; `order.create|get|setDiscountTax|confirm|cancel` (cancel gains an audit row only); `kitchen.board|advance` (**retained** — DashboardView card + Orders-page advance control); `payment.pay|refund` (receipt payload untouched); `drawer.*`; `report.*`; `settings.*`; `user.*`; `audit.list`; `system.backup|backups`; HTTP `GET /health`; IPC `"rpc"` + `"health:check"` envelopes.

## Renderer-side contracts (new modules, no transport impact)

```ts
// lib/orderStatus.ts — pure functions, unit-tested
type Bucket = "PENDING" | "PREPARING" | "COMPLETED" | "CANCELLED";
bucketOf(status: string): Bucket                 // D1 mapping; total over all six statuses
dayStart(now?: Date): Date                       // local midnight anchor used by listDay display
matchesSearch(order, query: string): boolean     // #id / customerName / tableLabel substring
summarize(orders): { total: number; pending: number; preparing: number; completed: number; cancelled: number }
canEdit(order): boolean                          // DRAFT || CONFIRMED-without-captured-payments
nextKitchenStep(kitchenStatus): string | null    // advance label for preparing orders
```

Components: `OrdersView.tsx` (page), `OrderPickerModal.tsx` (POS entry), `OrderDetailModal.tsx` (shared details/editor). All money rendering via existing `formatPkr`; all navigation via the existing `nav` CustomEvent.
