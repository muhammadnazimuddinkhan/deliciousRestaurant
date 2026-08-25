# Research: Orders Management Page & Kitchen UI Removal

**Date**: 2026-08-25 | **Feature**: 004-orders-management

All spec-level ambiguities were resolved during specification (0 NEEDS CLARIFICATION markers). This document resolves the remaining _technical_ unknowns surfaced by Phase 0. Findings are grounded in a read-only inspection of `App.tsx`, `PosView.tsx`, `KitchenView.tsx`, `DashboardView.tsx`, `order.service.ts`, `payment.service.ts`, `report.service.ts`, `rpc/index.ts`, `db-init.service.ts`, `prisma/schema.prisma`, and the existing test suites.

## D1 — Status bucket mapping (the four spec buckets vs six stored statuses)

**Decision**: The Orders page partitions orders into the four spec buckets using this mapping of the existing `Order.status` values:

| Spec bucket | Stored status(es)                         | Rationale                                                                  |
| ----------- | ----------------------------------------- | -------------------------------------------------------------------------- |
| Pending     | `DRAFT`                                   | Created, items being added, not yet confirmed/sent                         |
| Preparing   | `CONFIRMED` (kitchenStatus QUEUED…SERVED) | Confirmed into the fulfillment flow; includes PAID-partial? No — see below |
| Completed   | `PAID`, `COMPLETED`                       | Financially finalized (`paidAt` set) or fully fulfilled                    |
| Cancelled   | `CANCELLED`, `REFUNDED`                   | Terminal non-revenue states; both must stay visible in history             |

The card/detail always displays the **exact stored status string** as a badge; the bucket is used only for grouping, filtering, and the five summary counters. `PAID` sits in Completed because payment capture is the transaction-finalizing event (`payOrder` sets `status:"PAID"`, `paidAt`); `REFUNDED` groups with Cancelled for counting while keeping its own badge, matching how `cancellationsAndRefunds` already reports them together.

**Rationale**: The buckets must partition all six statuses or FR-003 ("all orders regardless of status") breaks; the mapping above reuses stored values verbatim with zero backend reinterpretation.

**Alternatives considered**: Five+ buckets exposing every raw status (spec fixes exactly five summary counts; rejected); treating PAID as Preparing until kitchen COMPLETED (a paid order can no longer be edited or cancelled — presenting it as "in progress" invites forbidden edits; rejected).

## D2 — Today scope & listing transport

**Decision**: One additive RPC `order.listDay` returns all orders created since local midnight (`createdAt >= startOfLocalDay(now)`, computed server-side from the host clock), including `orderItems` and `payments`, ordered newest-first. The renderer computes the five summary counts and runs search **client-side over this single array** — one fetch is the single source of truth for cards, counts, and search.

**Rationale**: 150–200 orders/day with ~10 lines each is a few hundred KB — trivially client-filterable (<1 ms per keystroke pass). One RPC avoids count/card drift between separate summary and list endpoints, mirrors `kitchenBoard`'s shape, and the `@@index([createdAt])` index already exists for the range scan.

**Alternatives considered**: Server-side search/summary RPCs (three endpoints to keep consistent, more registry surface for zero benefit at this scale; rejected); reuse `report.recentOrders` (caps at 50, MGR_ADMIN-only, omits items/payments; rejected).

## D3 — Live updates strategy (SC-002 ≤ 2 s)

**Decision**: `OrdersView` refetches on mount, after every local action, and on a **2-second interval** while visible (cleared on unmount). A lightweight in-flight guard prevents overlap; polling pauses when `document.hidden`. Counts derive from the same fetched array, so they update atomically with the cards.

**Rationale**: Single-machine SQLite + one indexed query makes 2 s polling effectively free, satisfies SC-002's ≤ 2 s without sockets/websockets infrastructure (no dependency budget), and matches Electron single-host reality where every writer shares the same DB.

**Alternatives considered**: Prisma `$use`/change feeds (not available for SQLite; rejected); manual-refresh-only (violates FR-006/SC-002; rejected); 5 s poll (misses SC-002; rejected).

## D4 — Customer/table fields: schema delta via versioned-DDL bootstrap

**Decision**: Add two nullable columns to `Order` — `customerName TEXT NULL`, `tableLabel TEXT NULL` — delivered by bumping `SCHEMA_VERSION` 2→3 in `db-init.service.ts`: base DDL gains the columns for fresh installs, and an idempotent upgrade step (`ALTER TABLE "Order" ADD COLUMN …`) applies when `markerVersion < 3`; `ensureSchema`'s early-return is restructured minimally so existing installs actually reach the upgrade path. `prisma/schema.prisma` is updated in lockstep (`customerName String?`, `tableLabel String?`). Validation: trimmed, ≤ 60 chars each; searchable case-insensitively client-side. Written via new additive `order.setCustomerInfo`, allowed while the order is editable (see D5).

**Rationale**: This repo deliberately does **not** use `prisma migrate` — there is no `prisma/migrations/` directory; ADR-0001 established the versioned-DDL bootstrap (`AppInitMarker.schemaVersion`) as the migration mechanism, and `ensureSchema` even contains an unreachable `< SCHEMA_VERSION` branch clearly intended for future upgrades. Nullable columns keep every existing row valid; no backfill, no relationship changes.

**Alternatives considered**: Introducing `prisma migrate dev` artifacts (parallel migration system contradicting repo convention/ADR-0001; rejected); encoding customer/table into the free-text `notes` field (unvalidable, unsearchable-by-field, corrupts user notes — fails FR-008; rejected); skipping storage and asking cashier to re-type per receipt (drops FR-004 entirely; rejected).

## D5 — Editing window extension (the one guard change)

**Decision**: `addItem`, `removeItem`, and new `setQuantity`/`setCustomerInfo` accept an order whose `status` is `DRAFT` **or** (`CONFIRMED` **and** no `Payment` rows with status `PAID` exist). Everything else (`PAID`, `COMPLETED`, `CANCELLED`, `REFUNDED`) stays hard-blocked with explicit expected-errors. Discounts/tax rules unchanged (manager-only). Cancellation rules unchanged (`DRAFT`/`CONFIRMED` without captured payments).

**Rationale**: FR-012 mandates editing pending _and preparing_ orders; today the guard is DRAFT-only (`orders.test.ts:67`). Payment-capture is the true immutability boundary in this codebase (`payOrder` blocks paid/completed/refunded/cancelled), so "CONFIRMED without captured payments" is precisely "preparing and not financially finalized". Inventory sale-deductions run at **payment time**, not confirm time, so pre-payment edits cannot desync stock.

**Alternatives considered**: DRAFT-only editing (drops half of US4; rejected); allowing edits after capture with compensating stock adjustments (touches audited money/stock logic — far riskier than the mandated feature needs; rejected); full order clone-and-supersede workflow (creates the duplicate-order confusion the spec explicitly forbids; rejected).

**Lockstep consequence**: `tests/integration/orders.test.ts` line 67 asserts the old `/draft/i` rejection post-confirm — updated to assert the new rule (edit succeeds pre-payment, blocked once PAID), with the new `order-editing.test.ts` covering the full matrix.

## D6 — Quantity changes

**Decision**: New additive service/RPC `order.setQuantity(orderId, orderItemId, quantity)` (integer 1–500, same bounds as `addItem`) that updates one `OrderItem` inside a transaction and flows through the existing `recompute()` totals path. The POS cart keeps its add-one/remove-one stepper mechanics (now functional on CONFIRMED-unpaid orders too, thanks to D5); the Orders-page editor uses `setQuantity` for direct quantity entry.

**Rationale**: Direct set avoids N round-trips when correcting "2 Biryanis → 1", works on grouped lines, and reuses `recompute` so totals math has exactly one implementation (FR-013, gate "financial math unchanged").

**Alternatives considered**: Renderer-side delete-then-re-add sequences (N× round trips, mid-sequence failures leave partial carts; rejected); changing `addItem` semantics to merge lines (alters an existing op's contract — violates byte-compatibility convention; rejected).

## D7 — Stale-edit / concurrent-modification protection (FR-019)

**Decision**: Line/content mutations (`setQuantity`, `setCustomerInfo`, and optionally `addItem`/`removeItem` via a new optional param) accept `expectedUpdatedAt?: string`. When provided, the service compares against the row's `updatedAt` inside the transaction and throws an expected error ("Order was modified elsewhere — reload and retry") on mismatch. The renderer sends it from the editor (captured at load) and surfaces the message with a reload action. Existing callers that omit the param behave exactly as today (backward compatible).

**Rationale**: `updatedAt` is already maintained by Prisma `@updatedAt`; optional-param addition changes no existing payload contract; transaction-scoped comparison closes the check-then-act gap (FR-019's stale-save scenario, including "completed elsewhere mid-edit").

**Alternatives considered**: Integer revision column (schema churn duplicating `updatedAt`; rejected); last-write-wins (silent data loss — precisely what FR-019 forbids; rejected); locking rows (SQLite single-writer makes it moot; rejected).

## D8 — Kitchen removal scope (renderer-only) & KITCHEN-role landing

**Decision**: Remove exclusively renderer-side Kitchen artifacts: `NAV` entry `kitchen`, `DEFAULT_TAB.KITCHEN` → `"orders"`, `case "kitchen"` branch, `KitchenView.tsx` file, `FlameIcon` import in `App.tsx`, and POS copy ("Confirm → Kitchen" → "Confirm order"; notice → "Order #N confirmed."). **Kept**: `kitchen.board` + `kitchen.advance` RPCs (DashboardView's "In kitchen" card polls the former; the Orders page's advance control uses the latter), `KITCHEN` role, all server services, all DB columns. The Orders page grants ADMIN/MANAGER/KITCHEN the advance control (QUEUED→PREPARING→READY→SERVED→COMPLETED stepper per existing transition matrix) on Preparing-bucket cards/details — preserving kitchen staff's workstation function inside the new surface. E2E specs referencing the Kitchen nav are updated in lockstep; `kitchen-board.e2e.spec.ts`'s ticket-flow coverage is carried into `orders-page.e2e.spec.ts`.

**Rationale**: The mandate is "remove only the Kitchen UI and its navigation references; do not unnecessarily delete or modify existing backend functionality." Status advancing is a business capability distinct from the removed screen; dropping it would strand the `SERVED→COMPLETED` transition and break Dashboard's live count.

**Alternatives considered**: Deleting `kitchen.advance`/`advanceKitchen` (breaks Dashboard card + lifecycle completion; explicitly forbidden; rejected); keeping a hidden Kitchen route (fails verification item "Kitchen is no longer visible in the sidebar/POS" in spirit — dead UI; rejected); renaming the screen to "Orders" while keeping ticket-board behavior (would not provide queue/search/history/edit; rejected).

## D9 — Search implementation

**Decision**: Pure client-side filter in `lib/orderStatus.ts`: query trimmed + lowercased; an order matches if the query is a substring of its `#id` string form, `customerName`, or `tableLabel`. Debounce unnecessary at this scale (single array pass ≪ frame budget); results render directly from filtered array preserving newest-first order; dedicated empty state when zero matches. Search box is the existing `SearchField` primitive placed prominently in the page header row (same pattern as POS menu search).

**Rationale**: Meets SC-001 (≤ 5 s incl. typing, actual ≈ instant) with zero server surface; reuses the exact UX pattern staff already know from POS.

**Alternatives considered**: Server-side `WHERE ... LIKE` search RPC (extra endpoint, no measurable gain at 150–500 rows; rejected); fuzzy/pinyin matching (out of scope, unpredictable for cashiers; rejected).

## D10 — Testing additions & audit coverage

**Decision**: Vitest unit tests for `lib/orderStatus.ts` pure helpers (bucket partition covers all six statuses, day-range boundaries, search cases). Integration tests: day-list scoping/shapes; editing matrix (D5) incl. `setQuantity` recomputation, stale-edit rejection (D7), cancel-preserves-items, customer-info persistence/validation, and AuditEvent rows for the new mutations (existing `recordAudit` helper). Playwright: lockstep nav updates in `shell-launch.e2e.spec.ts`; replace `kitchen-board.e2e.spec.ts` with `orders-page.e2e.spec.ts` covering create→queue→summary→search→details→edit→cancel→completed-read-only through real RPC traffic. All financial assertions continue to expect integer-cents values produced by the untouched `computeTotals`.

**Rationale**: Matches the repo's three-layer test convention; every FR maps to at least one automated assertion except physical-print concerns (none here — receipts untouched).

**Alternatives considered**: jsdom component tests (no jsdom infra in repo; rejected in 003, still rejected); mutating existing integration assertions freely beyond the documented lockstep points (forbidden by plan gate; rejected).
