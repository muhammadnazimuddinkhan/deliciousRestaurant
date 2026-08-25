---
description: "Task list for feature implementation"
---

# Tasks: Orders Management Page & Kitchen UI Removal

**Input**: Design documents from `/specs/004-orders-management/`
**Prerequisites**: plan.md ✅ | spec.md ✅ | research.md ✅ | data-model.md ✅ | contracts/rpc-contracts.md ✅ | quickstart.md ✅

**Tests**: INCLUDED — the spec mandates automated verification (§13 Verification, SC-001…007) and plan.md D10 defines exact suites. Test tasks are ordered **before** their implementation (red → green) per repo convention.

**Organization**: 6 user stories from spec.md — US1 queue+live summary+kitchen removal (P1), US2 search (P1), US3 details (P2), US4 edit-from-POS (P2), US5 cancel-preserved (P3), US6 completed-read-only (P3).

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (US1…US6)
- Every description carries the exact file path

## Path Conventions

Desktop Electron app at repo root: `src/renderer/` (UI), `server/` (services + RPC registry), `prisma/` (schema), `tests/{unit,integration,e2e}/`. No new top-level directories.

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Establish a green baseline so every later failure is attributable to this feature.

- [x] T001 Record pre-change baseline: run `npx vitest run`, `npx playwright test`, `npm run lint`; confirm all green and note counts in `specs/004-orders-management/acceptance-report.md` (create file with a "Baseline" section)

**Checkpoint**: Baseline recorded — safe to modify.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Schema columns, day-listing transport, and shared pure helpers that EVERY user story consumes.

**⚠️ CRITICAL**: No user story work begins until this phase is complete.

- [x] T002 [P] Add nullable `customerName String?` and `tableLabel String?` to `model Order` in `prisma/schema.prisma`
- [x] T003 Bump `server/services/db-init.service.ts` to `SCHEMA_VERSION = 3`: add both columns to base `CREATE TABLE "Order"` DDL, add idempotent upgrade step (`ALTER TABLE "Order" ADD COLUMN "customerName" TEXT` / `"tableLabel" TEXT`) applied when marker version ∈ (0, 3), and restructure the early-return in `ensureSchema()` so existing installs reach the upgrade path (per data-model.md §Schema delivery)
- [x] T004 [P] Write FAILING unit tests in `tests/unit/order-status.test.ts` for `bucketOf()` (partition covers all six stored statuses), `dayStart()` (local-midnight boundary), and `summarize()` (five counters from mixed-status fixtures) against the API in contracts/rpc-contracts.md §Renderer-side contracts
- [x] T005 Create `src/renderer/lib/orderStatus.ts` implementing `Bucket`, `bucketOf()`, `dayStart()`, `summarize()` exactly per research.md D1 mapping (Pending←DRAFT, Preparing←CONFIRMED, Completed←PAID|COMPLETED, Cancelled←CANCELLED|REFUNDED) until T004 passes
- [x] T006 [P] Write FAILING integration tests in `tests/integration/order-day-list.test.ts`: day scoping (yesterday-order excluded, midnight boundary), all-status inclusion, payload shape per contracts (`{ date, orders[] }` with items+payments, `createdAt desc`)
- [x] T007 Implement `listTodayOrders(prisma)` in `server/services/order.service.ts` returning `{ date, orders }` (include `orderItems` + `payments`, order `createdAt desc`, values verbatim — no recomputation) (depends T002, T003)
- [x] T008 Register `"order.listDay"` (roles ALL) in the registry in `server/rpc/index.ts` delegating to `listTodayOrders` (depends T007)

**Checkpoint**: `npx vitest run` green — foundation ready; user stories can proceed.

---

## Phase 3: User Story 1 — Today's Order Queue with Live Summary + Kitchen Removal (Priority: P1) 🎯 MVP

**Goal**: Sidebar/POS show Orders instead of Kitchen; an Orders page renders today's orders as cards with five live summary counts, and former Kitchen users can advance preparing tickets from it.

**Independent Test**: With several orders in mixed statuses, open Orders from the nav: all appear as complete cards, summary shows correct five counts, a status change performed via RPC reflects within ~2 s without reload, and no Kitchen option exists anywhere (nav, POS button, default tabs).

### Tests for User Story 1 ⚠️ write first, watch them fail

- [x] T009 [P] [US1] Replace `tests/e2e/kitchen-board.e2e.spec.ts` with `tests/e2e/orders-page.e2e.spec.ts` containing failing specs: queue lists created orders with number/time/total/status; summary counters correct across DRAFT/CONFIRMED/PAID/CANCELLED seeds; live update (confirm a draft via `page.evaluate` RPC → count/badge changes ≤ 2 s); KITCHEN-role user lands on Orders and can advance QUEUED→PREPARING→READY→SERVED→COMPLETED

### Implementation for User Story 1

- [x] T010 [US1] Create `src/renderer/components/OrdersView.tsx`: fetch `order.listDay` on mount, 2 s interval polling with in-flight guard paused on `document.hidden` (research.md D3), refetch after every local action; summary strip (Total/Pending/Preparing/Completed/Cancelled via `summarize()`); queue cards showing order number `#id`, date, time, customer/table when present, grouped item names × quantities, `formatPkr(total)`, Badge with **stored** status text colored by bucket; zero-order empty state (depends T005, T008)
- [x] T011 [US1] Rewire `src/renderer/App.tsx`: NAV entry `{ id: "orders", label: "Orders", roles: ["ADMIN","MANAGER","KITCHEN"] }` replacing kitchen (icon `<ClipboardListIcon />`), `DEFAULT_TAB.KITCHEN = "orders"`, switch `case "orders": return <OrdersView />`, remove KitchenView import and FlameIcon import (depends T010)
- [x] T012 [US1] Delete `src/renderer/components/KitchenView.tsx` (renderer-only removal; server `kitchen.*` RPCs stay — research.md D8) (depends T011)
- [x] T013 [P] [US1] De-kitchen POS copy in `src/renderer/components/PosView.tsx`: button label `"Confirm → Kitchen"` → `"Confirm order"`, notice `` `Order #${order!.id} sent to kitchen.` `` → `` `Order #${order!.id} confirmed.` ``; no behavior change
- [x] T014 [US1] Add status-advance control in `src/renderer/components/OrdersView.tsx` for Preparing-bucket orders visible to ADMIN/MANAGER/KITCHEN: single next-step button from `nextStepOf(kitchenStatus)` calling `kitchen.advance` with optimistic-disable + error toast on invalid transitions (depends T010)
- [x] T015 [US1] Lockstep-update `tests/e2e/shell-launch.e2e.spec.ts`: ADMIN array `"Kitchen"` → `"Orders"`, MANAGER array likewise, KITCHEN expectation `["Kitchen"]` → `["Orders"]` (depends T011)

**Checkpoint**: US1 fully functional alone — `npx playwright test tests/e2e/orders-page.e2e.spec.ts tests/e2e/shell-launch.e2e.spec.ts` green; Kitchen invisible in nav and POS.

---

## Phase 4: User Story 2 — Fast Order Search (Priority: P1)

**Goal**: A prominent search box filters today's queue instantly by order number, customer name, or table label.

**Independent Test**: Seed ≥ 30 orders (spec scale 100–150 exercised in QA), type an order number → only that card remains ≈ instantly; partial customer name (case-insensitive) → all its orders; garbage → explicit no-results state; clearing restores everything.

### Tests for User Story 2 ⚠️ write first

- [x] T016 [P] [US2] Append FAILING cases to `tests/unit/order-status.test.ts` for `matchesSearch()`: exact/substring `#id` numeric match ignores `#`, case-insensitive partial `customerName`, `tableLabel` match, orders lacking optional fields never match, empty/whitespace query matches all (contracts signature)

### Implementation for User Story 2

- [x] T017 [US2] Implement `matchesSearch(order, query)` in `src/renderer/lib/orderStatus.ts` per research.md D9 (trimmed lowercase substring over id-string, customerName, tableLabel) until T016 passes
- [x] T018 [US2] Add header-row `SearchField` (existing `src/renderer/components/ui/SearchField.tsx`) to `src/renderer/components/OrdersView.tsx`: client-side filter of the polled array preserving newest-first order, dedicated "No orders match" EmptyState distinct from the zero-orders empty state, autofocus-friendly placement (depends T017)
- [x] T019 [US2] Append search E2E specs to `tests/e2e/orders-page.e2e.spec.ts`: seed orders via RPC (one with customerName "Ali", tableLabel "T4"), assert filtering by number/name/table, no-results message, clear-restores-all (depends T018)

**Checkpoint**: US2 independently demoable — search works atop the MVP queue.

---

## Phase 5: User Story 3 — Complete Order Details (Priority: P2)

**Goal**: Clicking any card opens the full detail view with every financial field and payment rows.

**Independent Test**: Open details of an order with items, manager discount, tax, and a cash payment: number, date/time, customer/table, per-line name/unit-price/qty/line-total, subtotal, discount with reason, tax with rate, grand total, payment method(s)/tendered/change, status badge — all rendered, all money via `formatPkr`.

### Implementation for User Story 3

- [x] T020 [US3] Create `src/renderer/components/OrderDetailModal.tsx` (read-only mode first) on `ui/Modal.tsx` conventions: full field layout per FR-010 including `discountReason` conditional row, payments section, stored-status Badge; Escape/backdrop close (depends T005)
- [x] T021 [US3] Wire card-click in `src/renderer/components/OrdersView.tsx` to open `OrderDetailModal` keyed by fresh `order.get` fetch (never render stale polled data inside the modal) (depends T020)
- [x] T022 [US3] Append details E2E specs to `tests/e2e/orders-page.e2e.spec.ts`: pay an order with discount via RPC → open details → assert every FR-010 field visible with `Rs.` formatting (depends T021)

**Checkpoint**: Viewing flows complete (US1–US3) — queue, find, inspect all work independently.

---

## Phase 6: User Story 4 — Edit an In-Progress Order from POS (Priority: P2)

**Goal**: From POS, pick any editable (DRAFT or CONFIRMED-unpaid) order and add/remove lines, set quantities, capture customer/table — totals always server-recomputed, saved to the same order, duplicates impossible.

**Independent Test**: Create "2 Biryanis + 1 Cold Drink", confirm it; POS → Orders → select it → set Biryani to 1, add another Cold Drink → reopen: SAME order id holds 1×Biryani + 2×ColdDrink with recalculated total; a PAID twin refuses all edits; concurrent-modification attempt yields the stale-guard message.

### Tests for User Story 4 ⚠️ write first (this is the planned guard-change lockstep point)

- [x] T023 [P] [US4] Rewrite `tests/integration/order-editing.test.ts` as the FAILING full matrix: CONFIRMED-unpaid accepts addItem/removeItem; blocked for PAID/COMPLETED/CANCELLED/REFUNDED; `setQuantity` validates integer 1–500 and recomputes subtotal/tax/total via existing `computeTotals` values; stale `expectedUpdatedAt` rejected with "modified elsewhere"; `setCustomerInfo` trims/validates ≤ 60 chars, clears on empty string, persists; AuditEvent rows exist for both new actions (depends T002)
- [x] T024 [US4] Lockstep-update the guard pin in `tests/integration/orders.test.ts` (currently line 67 `/draft/i` post-confirm rejection): assert CONFIRMED-unpaid edit SUCCEEDS and add a PAID-blocks-edit assertion (plan.md Complexity Tracking deviation #1) (depends T023)

### Implementation for User Story 4

- [x] T025 [US4] Widen content-mutation guards in `server/services/order.service.ts`: `addItem`/`removeItem` permit `status === "DRAFT" || (status === "CONFIRMED" && no Payment{status:"PAID"})`, keep hard blocks + clear messages otherwise; accept optional `expectedUpdatedAt?: string` compared transactionally against `updatedAt` (research.md D5/D7) until T023/T024 pass (depends T023)
- [x] T026 [US4] Implement `setQuantity(prisma, orderId, orderItemId, quantity, opts)` in `server/services/order.service.ts`: integer 1–500, ownership check, transactional update + `recompute()`, `recordAudit("order.setQuantity", detail "#lineId qty old→new")` (depends T025)
- [x] T027 [US4] Implement `setCustomerInfo(prisma, orderId, {customerName?, tableLabel?}, opts)` in `server/services/order.service.ts`: trim, ≤ 60 chars each, empty string clears, `recordAudit("order.setCustomerInfo", …)` (depends T025)
- [x] T028 [US4] Register `"order.setQuantity"` + `"order.setCustomerInfo"` (roles CASHIER_PLUS) in `server/rpc/index.ts` passing actor userId (depends T026, T027)
- [x] T029 [P] [US4] Add `canEdit(order)` (DRAFT ‖ CONFIRMED-without-captured-payments) and `nextStepOf(kitchenStatus)` to `src/renderer/lib/orderStatus.ts` + unit cases in `tests/unit/order-status.test.ts` (depends T016)
- [x] T030 [US4] Add editable mode to `src/renderer/components/OrderDetailModal.tsx` active when `canEdit()`: quantity stepper/direct input → `order.setQuantity`, line remove → `order.removeItem`, add-item grid fed by `menu.list` honoring `isAvailable`, customer/table inputs saved via `order.setCustomerInfo`, all displayed totals taken verbatim from server responses, stale-guard error banner with Reload action, read-only notice otherwise (depends T028, T029)
- [x] T031 [US4] Create `src/renderer/components/OrderPickerModal.tsx`: search field + today's orders from `order.listDay` (reusing `matchesSearch`), status badges, select → opens `OrderDetailModal` (depends T017, T030)
- [x] T032 [US4] Add "Orders" toolbar button in `src/renderer/components/PosView.tsx` (next to Refresh) opening `OrderPickerModal` locally without leaving POS or discarding cart state (FR-011) (depends T031)
- [x] T033 [US4] Append edit-journey E2E to `tests/e2e/orders-page.e2e.spec.ts`: the 2-Biryani scenario end-to-end through POS picker incl. same-id assertion, recalculated `pos-total`-style figures, no duplicate order in `order.listDay` (depends T032)

**Checkpoint**: US1–US4 all functional — the headline workflow (edit sent order, no duplicates) is demonstrable.

---

## Phase 7: User Story 5 — Cancel Without Deleting (Priority: P3)

**Goal**: Cancelling flips status, keeps the record forever-visible in today's history with original contents intact.

**Independent Test**: Cancel a pending order from the UI: it stays listed with Cancelled badge; its details still show original items/prices/totals unchanged; an AuditEvent records who cancelled.

### Implementation for User Story 5

- [x] T034 [US5] Add `recordAudit(prisma, { action: "order.cancel", entityType: "Order", entityId, detail })` to `cancelOrder` in `server/services/order.service.ts` (additive; cancellation rules untouched) (depends T025 for audit-pattern consistency)
- [x] T035 [US5] Add Cancel affordance for `canEdit()` orders in `src/renderer/components/OrderDetailModal.tsx` (+ card-level shortcut in `src/renderer/components/OrdersView.tsx`) using `ui/ConfirmDialog.tsx` danger pattern → `order.cancel` → list refresh (depends T030)
- [x] T036 [P] [US5] Append preservation assertions to `tests/integration/order-editing.test.ts`: after cancel, `orderItems`/`payments` rows unchanged and retrievable, AuditEvent present, further edits rejected (depends T023)
- [x] T037 [US5] Append cancel E2E to `tests/e2e/orders-page.e2e.spec.ts`: cancel → still in queue with Cancelled badge → details show original contents (depends T035, T034)

**Checkpoint**: History integrity proven — nothing is ever deleted.

---

## Phase 8: User Story 6 — Completed Orders Visible but Read-Only (Priority: P3)

**Goal**: Paid/completed/refunded orders open fully detailed but offer zero mutation paths.

**Independent Test**: Open a completed order: no editors, no cancel button, informational finalized notice; direct RPC mutation attempts fail with the guard message while the record stays byte-identical.

### Implementation for User Story 6

- [x] T038 [US6] Enforce presentation read-only in `src/renderer/components/OrderDetailModal.tsx` + `src/renderer/components/OrdersView.tsx` for non-`canEdit()` orders: hide all editors/cancel, show "Finalized — read-only" hint (FR-017) (depends T030, T035)
- [x] T039 [P] [US6] Append terminal-state rejection assertions to `tests/integration/order-editing.test.ts`: addItem/setQuantity/setCustomerInfo/cancel each reject on PAID, COMPLETED, REFUNDED, CANCELLED with stable messages (depends T023)
- [x] T040 [US6] Append read-only E2E to `tests/e2e/orders-page.e2e.spec.ts`: completed order renders without edit controls; RPC mutation attempt surfaces graceful error toast (depends T038)

**Checkpoint**: All six stories independently functional.

---

## Phase 9: Polish & Cross-Cutting Concerns

**Purpose**: Whole-feature verification and acceptance evidence.

- [x] T041 Execute `specs/004-orders-management/quickstart.md` §Manual QA script end-to-end on a dev run; run `npm test` (vitest + playwright), `npm run lint`, `npm run build`; record all outcomes in `specs/004-orders-management/acceptance-report.md` (baseline vs final counts)
- [x] T042 Walk spec.md §13 Verification checklist item-by-item against the running app; fix any gap found (returning to the owning story's files only) and note resolution in `acceptance-report.md`

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: none — start immediately
- **Foundational (Phase 2)**: T002 → T003; T004 → T005; T006 independent; T007 needs T002+T003; T008 needs T007 — **blocks all stories**
- **US1 (Phase 3)**: needs Phase 2; internal order T009 → T010 → T011 → T012/T014/T015 (T013 parallel anytime)
- **US2 (Phase 4)**: needs US1's OrdersView (T010) — T016/T017 can start during US1 UI work (different files)
- **US3 (Phase 5)**: needs T010; independent of US2
- **US4 (Phase 6)**: backend chain T023 → T024/T025 → T026/T027 → T028; UI chain T029 → T030 → T031 → T032 → T033; backend and UI chains can interleave after T028+T029
- **US5 (Phase 7)**: needs T030 (modal host); T034 anytime after T025
- **US6 (Phase 8)**: needs T030 + T035 (final UI states)
- **Polish (Phase 9)**: needs all stories complete

### User Story Dependencies

- US1 → none (foundation only). US2/US3 → US1 surface. US4 → US3's modal (host) + own backend. US5 → US4's modal editor (cancel lives beside editors). US6 → US4's `canEdit()` gate. Stories remain **independently testable** at each checkpoint despite these host-component relationships.

### Parallel Opportunities

- Phase 2: T002 ∥ T004 ∥ T006 (three different files)
- Cross-phase: T013 (POS copy) ∥ all of US1 UI; T016/T017 (search lib) during US1 UI; T029 during US4 backend; T034/T036 during earlier UI work
- Within stories: test-writing tasks ([P]) precede their implementations; different-file implementation pairs marked [P]

```bash
# Example parallel batch — Foundation:
Task: "T002 schema columns in prisma/schema.prisma"
Task: "T004 failing unit tests in tests/unit/order-status.test.ts"
Task: "T006 failing integration tests in tests/integration/order-day-list.test.ts"

# Example parallel batch — US1:
Task: "T013 de-kitchen copy in src/renderer/components/PosView.tsx"
Task: "T010 OrdersView page in src/renderer/components/OrdersView.tsx"
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. T001 baseline → T002–T008 foundation
2. T009–T015 (US1) → **STOP and VALIDATE**: Kitchen gone everywhere; queue + live counts working; `npm test` green
3. Demo-ready increment even if stopped here

### Incremental Delivery

1. Foundation → US1 (**MVP**) → validate checkpoint
2. - US2 (search) → counter-viable at 150-order volume → validate
3. - US3 (details) → full visibility → validate
4. - US4 (editing) → duplicate-order pain eliminated (headline value) → validate
5. - US5 + US6 (history integrity + immutability guarantees) → spec-complete
6. Phase 9 → acceptance evidence

### Single-Developer Strategy (this repo's reality)

Execute phases strictly in order T001→T042; [P] marks are safe file-level batching hints for a single session, not team assignments.

---

## Notes

- Commit after each checkpoint (repo convention: conventional commits referencing `004-orders-management`)
- All money math stays server-side via existing `computeTotals`/`recompute`; renderer formats with existing `formatPkr` only
- Never weaken an existing test — the only permitted edits are the two documented lockstep points (T015, T024) plus suite extensions
- Avoid: touching unrelated screens (Menu/Inventory/Drawer/Reports/Users/System stay untouched), adding dependencies, new IPC channels
