# Data Model: 005-edit-order-pos

Phase 1 output. **No database schema changes** — `prisma/schema.prisma` remains at v3 (as delivered by feature 004). This document records the entities the feature reads/writes and the one new _renderer-only, non-persisted_ session concept.

## Persisted entities (unchanged, consumed as-is)

### Order

A single sale record; the unit of in-place editing.

| Field                                                                    | Type / Values                                                               | Role in this feature                                                                |
| ------------------------------------------------------------------------ | --------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| `id`                                                                     | int, PK                                                                     | **Preserved across every edit/save/cancel/pay** (FR-006)                            |
| `status`                                                                 | `DRAFT \| CONFIRMED \| PAID \| COMPLETED \| CANCELLED \| REFUNDED` (string) | Gates editability; cancellation target state                                        |
| `kitchenStatus`                                                          | `QUEUED \| PREPARING \| READY \| SERVED \| COMPLETED \| null`               | Untouched by editing; nulled only by existing cancel                                |
| `subtotalCents`, `discountCents`, `taxRateBps`, `taxCents`, `totalCents` | int (integer cents)                                                         | Recomputed **server-side only** via `recompute`/`computeTotals` after each mutation |
| `discountReason`                                                         | string?                                                                     | Required for non-zero discounts (existing rule)                                     |
| `customerName`, `tableLabel`                                             | string?, ≤ 60 chars                                                         | Editable via existing `order.setCustomerInfo`; rendered in POS banner               |
| `notes`                                                                  | string?                                                                     | Displayed; not edited by this feature                                               |
| `createdAt`, `updatedAt`, `paidAt`                                       | datetime                                                                    | `updatedAt` is the concurrency token (`expectedUpdatedAt`)                          |

Relations: `orderItems → OrderItem[]`, `payments → Payment[]`.

### OrderItem

Line-item snapshot on an order.

| Field                            | Type        | Role in this feature                                                                                                           |
| -------------------------------- | ----------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `id`                             | int         | Target of `removeItem` / `setQuantity`; grouped client-side by `menuItemId:unitPriceCents` for display (existing `groupLines`) |
| `orderId`                        | int         | Always the loaded order's id — lines never migrate between orders                                                              |
| `menuItemId`                     | int         | Used by `addItem` and snapshot-diff restore                                                                                    |
| `nameSnapshot`, `unitPriceCents` | string, int | Immutable snapshots from menu at add-time                                                                                      |
| `quantity`, `lineTotalCents`     | int         | `quantity` ∈ [1,500] per line (existing validation)                                                                            |

### Payment

Money captured against an order.

| Field                                          | Type / Values                                        | Role in this feature                                                                                                                  |
| ---------------------------------------------- | ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `orderId`                                      | int → Order                                          | Checkout during an edit session targets the **loaded order's id** (FR-012); presence of a `PAID` payment makes the order non-editable |
| `method`                                       | `CASH \| CARD`                                       | Existing checkout flow unchanged                                                                                                      |
| `amountCents`, `tenderedCents?`, `changeCents` | int                                                  | Existing multi-tender semantics                                                                                                       |
| `status`                                       | `PENDING \| PAID \| FAILED \| CANCELLED \| REFUNDED` | Drives editability gate + read-only routing                                                                                           |

## State transitions relevant to this feature

```text
                    ┌────────────────────────────────────────────────────────┐
                    │  editable via this feature (canEdit == true)           │
                    │                                                        │
 DRAFT ──confirm──▶ CONFIRMED(unpaid) ──payment.pay(fully paid)──▶ PAID ──▶ COMPLETED (kitchen)
   │                    │        ▲                                       ▲
   │                    │        └── partial payment keeps CONFIRMED        │
   │                    │                                                   │
   └──cancel──┐         └──cancel──────┐                                      │
              ▼                        ▼                                      │
          CANCELLED ◀───────────────────┘        PAID ──refund──▶ REFUNDED ◀──┘
   (record kept, kitchenStatus null, audit emitted)

  Editing rules:
    DRAFT, CONFIRMED-unpaid  → content mutations allowed (add/remove/qty/customer/discount*)
    *discount changes: MANAGER/ADMIN only (enforced server-side in setDiscountAndTax)
    PAID/COMPLETED/CANCELLED/REFUNDED → read-only everywhere (modal view only)
```

Every transition/mutation above is executed exclusively by pre-existing service functions; this feature adds no transitions.

## Renderer-side session concept (non-persisted)

### EditSession

Lives in `PosView` component state for the duration of an in-cart edit; destroyed on Done/Discard/navigation/payment completion. Never touches storage or IPC beyond documented RPCs.

| Member     | Type                                                                                                                   | Purpose                                                                                                                                              |
| ---------- | ---------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `source`   | `"new" \| "existing"`                                                                                                  | `"new"` = today's behavior (created lazily on first add); `"existing"` = loaded via pending-edit handoff → drives banner (FR-003), action row, guard |
| `snapshot` | `{ items: Array<{ menuItemId, unitPriceCents, quantity }>, customerName: string \| null, tableLabel: string \| null }` | Captured immediately after `order.get` at load; baseline for Discard (FR-009) and dirty detection (FR-010)                                           |
| `dirty`    | boolean                                                                                                                | Derived: current cart/details differ from snapshot → enables unsaved-changes warning                                                                 |

**Discard algorithm** (pure helper `diffSnapshot` → op list executed through existing RPCs):

1. For each current line group not present in snapshot (by `menuItemId+unitPriceCents`) or exceeding snapshotted quantity → `order.setQuantity` down to snapshot qty, then `order.removeItem` for surplus/new groups.
2. For each snapshotted group missing/reduced in cart → `order.addItem` (existing menu price lookup revalidates availability; if an item became unavailable mid-session, restore surfaces the server error and offers Reload — acceptable, logged edge case).
3. `order.setCustomerInfo` back to snapshotted customer/table.
4. Clear session → clean New Sale state (FR-009).

Ops are applied sequentially like `PosView.removeLines` does today; each returns the fresh order so subsequent ops use correct `expectedUpdatedAt`. A failure mid-restore leaves partial progress visible with the error shown (no silent loss; user can retry Discard).

## Validation rules inherited (not reimplemented)

- Quantity integer 1–500; labels ≤ 60 chars trimmed-to-null; discount ≥ 0 with reason when > 0; tax rate 0–10000 bps; confirm requires ≥ 1 item; cancel blocked with captured payments ("refund instead"); all enforced inside existing services.
