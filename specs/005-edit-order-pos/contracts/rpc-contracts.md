# Contracts: 005-edit-order-pos

Phase 1 output. **No new IPC channels, RPC operations, HTTP routes, or preload methods.** The app's transport is the existing single `ipcMain.handle("rpc", …)` channel (`electron/main.ts`) dispatching named operations via `server/rpc/index.ts` (role-guarded) to `server/services/*.ts`. This document pins the **reused** operation contracts this feature depends on, plus the two **internal renderer contracts** it introduces.

## Reused RPC operations (unchanged)

All money values are integer cents; timestamps are ISO strings; every mutating op re-validates editability + staleness server-side and returns the full fresh order (with `orderItems`, `payments`, and recomputed totals).

### Queries

| Operation       | Roles | Payload       | Returns                            | Notes                                    |
| --------------- | ----- | ------------- | ---------------------------------- | ---------------------------------------- |
| `order.get`     | ALL   | `{ orderId }` | Full order incl. items + payments  | Used at edit-session load                |
| `order.listDay` | ALL   | `{}`          | `{ date, orders: OrderSummary[] }` | Orders screen source (existing 2 s poll) |
| `menu.list`     | ALL   | `{}`          | `Category[]`                       | Menu grid / add-items                    |

### Content mutations (CASHIER_PLUS; each accepts optional `expectedUpdatedAt`)

| Operation               | Payload                                                     | Behavior preserved                                            |
| ----------------------- | ----------------------------------------------------------- | ------------------------------------------------------------- |
| `order.addItem`         | `{ orderId, menuItemId, quantity }`                         | Availability + 1–500 qty validated; line snapshot created     |
| `order.removeItem`      | `{ orderId, orderItemId }`                                  | Deletes one physical line                                     |
| `order.setQuantity`     | `{ orderId, orderItemId, quantity }`                        | Line total = unit × qty; audit event emitted                  |
| `order.setCustomerInfo` | `{ orderId, customerName?, tableLabel? }`                   | ≤ 60 chars, trim-to-null; audit event emitted                 |
| `order.setDiscountTax`  | `{ orderId, discountCents?, discountReason?, taxRateBps? }` | **MANAGER/ADMIN only for discount**; reason required when > 0 |

### Lifecycle & payment

| Operation       | Roles        | Payload                                             | Behavior preserved                                                                                                                                                                                     |
| --------------- | ------------ | --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `order.confirm` | CASHIER_PLUS | `{ orderId }`                                       | DRAFT → CONFIRMED only; rejects empty order                                                                                                                                                            |
| `order.cancel`  | CASHIER_PLUS | `{ orderId }`                                       | DRAFT/CONFIRMED-unpaid → CANCELLED (status-only; record kept; kitchenStatus nulled; audit emitted); paid orders must refund instead                                                                    |
| `payment.pay`   | CASHIER_PLUS | `{ orderId, method, tenderedCents?, allocations? }` | Multi-tender against the given `orderId`; full payment flips order → PAID; inventory deducted — **during an edit session `orderId` is always the loaded order's id**, so no second sale can be created |

**Error contract (reused verbatim)**: expected failures reject with human-readable messages, notably `"Order was modified elsewhere. Reload the order and try again."` (stale `expectedUpdatedAt` → triggers stale-reload UI) and `"This order can no longer be edited."` (terminal status mid-session).

## Internal renderer contract 1 — pending-edit handoff

New module `src/renderer/lib/posEditRequest.ts` (in-memory module singleton; survives view remounts caused by tab switching; window lifetime only):

```ts
export function setPendingEditOrder(orderId: number): void;
export function consumePendingEditOrder(): number | null; // returns and clears
```

Protocol:

1. Producer (`OrdersView` Open/Edit button or `OrderPickerModal` selection): calls `setPendingEditOrder(id)` **then** `document.dispatchEvent(new CustomEvent("nav", { detail: "pos" }))` — the pre-existing cross-tab navigation event consumed by `App.tsx`.
2. Consumer (`PosView`, mount effect): `consumePendingEditOrder()`; if non-null → fetch via `order.get`; editable per `canEdit()` → enter edit session with banner "Editing order #N"; if the order became non-editable between click and load → fall back to read-only notice (and OrdersView remains authoritative on next poll).
3. Handoff is best-effort: a stale unconsumed request from a previous session is acceptable to drop on logout (module state dies with window; login always remounts shell).

## Internal renderer contract 2 — edit-session helpers

New pure module `src/renderer/lib/posEditSession.ts` (**no React, no RPC imports** — fully unit-testable):

```ts
export interface SessionSnapshot {
  items: { menuItemId: number; unitPriceCents: number; quantity: number }[]; // grouped by menuItemId+unitPriceCents
  customerName: string | null;
  tableLabel: string | null;
}

export function buildSnapshot(order: OrderLike): SessionSnapshot;
export type RestoreOp =
  | { kind: "setQuantity"; orderItemId: number; quantity: number }
  | { kind: "removeItem"; orderItemId: number }
  | { kind: "addItem"; menuItemId: number; quantity: number }
  | { kind: "setCustomerInfo"; customerName: string | null; tableLabel: string | null };
export function diffForRestore(current: OrderLike, snapshot: SessionSnapshot): RestoreOp[];
export function isDirty(current: OrderLike, snapshot: SessionSnapshot): boolean;
```

Caller (`PosView`) executes `RestoreOp`s sequentially over the existing RPCs listed above (setQuantity/removeItem need mapping group→physical line ids already available from `groupLines`). This keeps all business rules server-side while giving deterministic Discard semantics (FR-009) and unsaved-changes detection (FR-010).

## UI behavior contract (renderer)

- **Edit mode indication**: cart header shows `Editing order #N` badge/banner distinct from "New sale" (FR-003); customer name + table inputs appear in cart pane during sessions (pre-filled from order).
- **Action row (edit session, CONFIRMED-unpaid or DRAFT-loaded)**:
  - `Done` (= Save; data persisted incrementally) → ends session, clean New Sale state.
  - `Discard changes` → ConfirmDialog → run `diffForRestore` ops → clean state.
  - `Cancel order` → ConfirmDialog → `order.cancel` → clean state.
  - `Pay Cash` / `Pay Card` → existing `CheckoutModal` against loaded `orderId`.
  - Existing DRAFT new-sale buttons unchanged when `source === "new"` (FR-014).
- **Unsaved-changes guard**: leaving POS tab / starting a new sale / opening picker while `dirty` → ConfirmDialog "discard changes?" (FR-010).
- **Routing**: Open/Edit visible only where `canEdit(order)` is true; finalized orders keep current modal behavior.

## E2E-visible selectors (new)

`data-testid`: `editing-banner` ("Editing order #N"), `customer-name-input`, `table-label-input`, `done-editing`, `discard-changes`, `edit-cancel-order`, plus reuse of existing `pos-screen`, `cart-line`, `pos-total`, `orders-search`, `order-card-*`.
