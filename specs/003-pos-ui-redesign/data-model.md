# Data Model: POS UI/UX Redesign with PKR & Dual-Copy Receipts

**Date**: 2026-08-24 | **Feature**: 003-pos-ui-redesign

**Schema impact: NONE.** No Prisma model, column, enum, or index changes. This feature introduces presentation-layer entities and reuses the existing `ApplicationSetting` key/value store. Money remains integer cents; tax remains basis points.

## Entities (presentation layer)

### DisplayMoney (module contract, not persisted)

| Aspect          | Rule                                                                                     |
| --------------- | ---------------------------------------------------------------------------------------- |
| Input           | integer minor units (`number`, cents) exactly as produced by existing services           |
| Output          | `"Rs. " + grouped digits`; 2 decimals only when fractional (`Rs. 1,500`, `Rs. 1,250.50`) |
| Signed variant  | `Rs. -50` for discount/refund display contexts                                           |
| Parse companion | rupee text → cents via existing `Math.round(parseFloat * 100)` convention                |
| Invariants      | pure function; no rounding of its own; single import site for every screen               |

### ReceiptCopy (view model derived at render time — not persisted)

| Field                         | Source                                | Rules                                                                                          |
| ----------------------------- | ------------------------------------- | ---------------------------------------------------------------------------------------------- |
| `copyType`                    | constant per instance                 | `"CASHIER"` \| `"CUSTOMER"` — rendered as visible banner **CASHIER COPY** / **CUSTOMER COPY**  |
| `restaurant`                  | settings profile merged with defaults | name required ("Delicious Restaurant" fallback); address/phone omitted when blank              |
| `orderNumber`                 | payment result `orderId`              | rendered as `Order #<id>`                                                                      |
| `issuedDate`, `issuedTime`    | payment result timestamps             | local format `DD-Mon-YYYY`, `HH:mm`                                                            |
| `cashierName`                 | session user at payment time          | string                                                                                         |
| `lines[]`                     | `receipt.lines`                       | `nameSnapshot`, `quantity`, `unitPriceCents→formatPkr`, `lineTotalCents→formatPkr`             |
| `subtotal/discount/tax/total` | receipt totals                        | each via `formatPkr`; discount signed; tax row includes `(bps/100).toFixed(2)%` label as today |
| `payments[]`                  | `receipt.payments`                    | method (`CASH`/`CARD`), amount, tendered/change when cash                                      |
| `footer`                      | profile `receiptFooter`               | optional line                                                                                  |

Validation rules: builder MUST throw if required numeric fields are missing/non-finite (defensive; server already guarantees shape). Both copies always derive from the same payment payload — divergence is structurally impossible.

### RestaurantProfile (persisted in existing `ApplicationSetting`)

| Key                        | Default                    | Constraints                      |
| -------------------------- | -------------------------- | -------------------------------- |
| `restaurant.name`          | `"Delicious Restaurant"`   | non-empty after trim, ≤ 60 chars |
| `restaurant.address`       | empty (omitted on receipt) | ≤ 200 chars                      |
| `restaurant.phone`         | empty (omitted on receipt) | ≤ 40 chars                       |
| `restaurant.receiptFooter` | empty (omitted on receipt) | ≤ 200 chars                      |

Storage mechanics identical to existing config keys (string values, upsert, invalid input rejected with expected error before write).

### NavigationModule (static registry in shell)

| Module      | Target view   | Roles (mirrors existing RPC guards)                 |
| ----------- | ------------- | --------------------------------------------------- |
| Dashboard   | DashboardView | ADMIN, MANAGER                                      |
| POS         | PosView       | ADMIN, MANAGER, CASHIER                             |
| Kitchen     | KitchenView   | ADMIN, MANAGER, KITCHEN, CASHIER*                   |
| Menu        | MenuAdmin     | ADMIN, MANAGER                                      |
| Inventory   | InventoryView | ADMIN, MANAGER, INVENTORY                           |
| Cash Drawer | DrawerView    | all roles (close is manager-gated in-view as today) |
| Reports     | ReportsView   | ADMIN, MANAGER                                      |
| Users       | UsersAdmin    | ADMIN                                               |
| System      | StatusArea    | ADMIN, MANAGER                                      |

\* Kitchen read-only board visibility follows current `kitchen.board` ALL-role access; advancement remains guarded server-side. Registry is the single client-side visibility source; the server remains authoritative.

### TicketStatusPresentation (kitchen board mapping — display labels only)

| Server status      | Badge label | State transition behavior              |
| ------------------ | ----------- | -------------------------------------- |
| QUEUED             | New         | advance → PREPARING (existing matrix)  |
| PREPARING          | Preparing   | advance → READY                        |
| READY              | Ready       | advance → SERVED                       |
| SERVED / COMPLETED | Completed   | terminal; leaves active board as today |

## State Transitions

No new persistent state machines. The order lifecycle (DRAFT→CONFIRMED→PAID→COMPLETED/CANCELLED/REFUNDED), kitchen matrix, payment statuses, and drawer OPEN/CLOSED states are consumed exactly as defined by features 001–002. The only new client-side state is ephemeral UI state (active modal, preview tab, toast queue) which does not survive reloads by design.

## Integrity Rules

- Settings writes go through the new guarded RPC only; renderer never composes setting keys ad hoc.
- Receipt printing consumes already-fetched data; the print channel performs no DB reads and no role checks beyond requiring a live session token envelope (consistent with the existing `rpc` channel's transport posture).
- All monetary strings shown anywhere must originate from `lib/currency.ts` — enforced by code review + a lint-friendly convention (no template-literal `$` currency in views) + SC-001 automated scan.
