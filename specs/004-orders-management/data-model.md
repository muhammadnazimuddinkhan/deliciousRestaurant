# Data Model: Orders Management Page & Kitchen UI Removal — 004-orders-management

**Date**: 2026-08-25
**Scope**: Existing entities reused verbatim; one additive nullable-column delta. No relationship, index (beyond existing), or lifecycle-rule changes.

## Entity: Order _(existing — modified additively)_

A customer's request recorded at a point in time. Unchanged fields keep their meanings; two nullable columns are added.

| Field            | Type / Constraints                    | Notes                                                                                               |
| ---------------- | ------------------------------------- | --------------------------------------------------------------------------------------------------- |
| id               | int, PK, autoincrement                | Rendered as `#<id>` order number                                                                    |
| status           | text, indexed                         | `DRAFT` \| `CONFIRMED` \| `PAID` \| `COMPLETED` \| `CANCELLED` \| `REFUNDED`                        |
| kitchenStatus    | text?, nullable                       | `QUEUED` \| `PREPARING` \| `READY` \| `SERVED` \| `COMPLETED`; null unless confirmed; **unchanged** |
| subtotalCents    | int                                   | Sum of line totals; maintained by existing `recompute()`                                            |
| discountCents    | int                                   | Manager-gated via existing `setDiscountAndTax`                                                      |
| taxRateBps       | int                                   | Basis points 0–10000                                                                                |
| taxCents         | int                                   | Half-up via existing `computeTotals`                                                                |
| totalCents       | int                                   | Derived                                                                                             |
| discountReason   | text?                                 | Required when discount > 0                                                                          |
| notes            | text?                                 | Free text — **not** used for customer/table data (see research D4)                                  |
| **customerName** | **text?, nullable — NEW (schema v3)** | Trimmed ≤ 60 chars; optional customer identifier for search/display                                 |
| **tableLabel**   | **text?, nullable — NEW (schema v3)** | Trimmed ≤ 60 chars; optional table/location label                                                   |
| createdAt        | datetime, indexed                     | Day-scope anchor (`>= local midnight`)                                                              |
| updatedAt        | datetime (`@updatedAt`)               | Optimistic-concurrency token for `expectedUpdatedAt` guard                                          |
| paidAt           | datetime?                             | Set by payment capture                                                                              |

Relationships unchanged: has many `OrderItem`, has many `Payment`.

## Entity: OrderItem _(existing — untouched)_

| Field          | Notes                                  |
| -------------- | -------------------------------------- |
| id             | PK                                     |
| orderId        | FK → Order (RESTRICT)                  |
| menuItemId     | FK → MenuItem (RESTRICT)               |
| nameSnapshot   | Item name as captured at order time    |
| unitPriceCents | Price as captured at order time        |
| quantity       | int ≥ 1 (≤ 500 per service validation) |
| lineTotalCents | unitPriceCents × quantity              |

Snapshot semantics already satisfy FR-018 (historical orders unaffected by later catalog edits).

## Entity: Payment _(existing — untouched, read by new UI)_

Read-only inputs to the Orders detail view: `method`, `amountCents`, `status` (`PENDING|PAID|FAILED|CANCELLED|REFUNDED`), `tenderedCents`, `changeCents`. Presence of any `status:"PAID"` row is the immutability boundary for editing.

## Status model & state transitions

### Bucket mapping (display grouping only — stored status always shown on badges)

```
Pending     ← DRAFT
Preparing   ← CONFIRMED
Completed   ← PAID, COMPLETED
Cancelled   ← CANCELLED, REFUNDED
```

### Transition rules (all pre-existing; this feature changes none)

```
DRAFT ──confirm──▶ CONFIRMED(QUEUED) ──advance──▶ PREPARING ──▶ READY ──▶ SERVED ──▶ COMPLETED
  │                    │                                                            ▲
  │                    ├──pay(full)──▶ PAID ──────────────refund──▶ REFUNDED         │
  │                    ├──pay(partial)─▶ CONFIRMED (stays Preparing)                 │
  ├──cancel──▶ CANCELLED ◀─────────────cancel (no captured payments)────────────────┘? no —
  └─────────────────────────────── cancel only from DRAFT|CONFIRMED unpaid
```

Authoritative guards (unchanged code paths): `confirmOrder` (non-empty DRAFT only), `cancelOrder` (DRAFT/CONFIRMED without captured payments), `payOrder` (blocks PAID/COMPLETED/REFUNDED/CANCELLED), `refundOrder` (MANAGER/ADMIN, PAID/COMPLETED only), `canTransitionKitchen` matrix.

**Editing window (the feature's single guard change)**: content mutations (`addItem`, `removeItem`, `setQuantity`, `setCustomerInfo`) permitted while `status ∈ {DRAFT}` **or** `status = CONFIRMED ∧ no captured payments`. All other mutations' windows unchanged. Completed bucket is read-only everywhere (FR-017).

## Validation rules (new paths)

- `customerName` / `tableLabel`: optional; when present trimmed non-empty, ≤ 60 chars.
- `setQuantity.quantity`: integer 1–500 (same bounds as `addItem`).
- `expectedUpdatedAt`: when supplied, must equal the stored `updatedAt` at write time inside the transaction, else expected error "Order was modified elsewhere…".
- Money fields are never accepted from the client on these paths — always derived server-side by `recompute()`.

## Schema delivery (versioned-DDL bootstrap v2 → v3)

1. `prisma/schema.prisma`: add `customerName String?` and `tableLabel String?` to `model Order`.
2. `db-init.service.ts`: `SCHEMA_VERSION = 3`; base `CREATE TABLE "Order"` gains both columns; upgrade step for `markerVersion ∈ (0, 3)`:
   - `ALTER TABLE "Order" ADD COLUMN "customerName" TEXT`
   - `ALTER TABLE "Order" ADD COLUMN "tableLabel" TEXT`
     applied once, guarded by the marker update inside the same transaction; fresh installs skip straight to base DDL at v3.
3. No `prisma/migrations/` directory is introduced (repo convention per ADR-0001 — see research D4).
4. Existing databases upgrade in place on next launch; all existing rows keep NULL in the new columns → zero backfill.
