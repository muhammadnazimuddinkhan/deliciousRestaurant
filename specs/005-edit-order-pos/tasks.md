---
description: "Task list for feature 005-edit-order-pos"
---

# Tasks: Edit Existing Order in Current Sale Screen

**Input**: Design documents from `/specs/005-edit-order-pos/`
**Prerequisites**: plan.md ✅ | spec.md ✅ | research.md ✅ | data-model.md ✅ | contracts/rpc-contracts.md ✅ | quickstart.md ✅

**Tests**: INCLUDED — the feature description explicitly requires running unit, integration, and E2E tests; plan.md D8 fixes the test files. Write each story's tests first and watch them fail before implementing.

**Organization**: Tasks are grouped by user story (spec §User Scenarios): US1 open-in-POS (P1) · US2 modify-and-save-in-place (P1) · US3 discard-safely (P2) · US4 cancel-with-confirmation (P2) · US5 pay-against-edited-order + list freshness (P3).

**Scope reminder**: ZERO server/electron/prisma changes. All work is in `src/renderer/**` and `tests/**`.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (US1…US5)
- Exact file paths included in every description

## Path Conventions

Desktop app (Electron main + React renderer), single project layout:

```text
src/renderer/components/   # views/modals (PosView, OrdersView, OrderPickerModal)
src/renderer/lib/          # pure helpers (no React, no RPC imports)
tests/unit|integration/    # Vitest (integration uses tests/helpers/db.ts)
tests/e2e/                 # Playwright Electron specs
```

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Verify the branch baseline before any feature work

- [x] T001 Confirm clean baseline on branch `005-edit-order-pos`: run `npm install`, `npx vitest run` (all green), `npm run lint` (clean); record results — no source files changed

**Checkpoint**: Baseline green; no code written yet.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Pure edit-session helpers consumed by US2 (dirty detection) and US3 (snapshot restore). Must exist before any user story implementation.

**⚠️ CRITICAL**: No user story work can begin until this phase is complete

- [x] T002 [P] Write failing unit tests for edit-session helpers in `tests/unit/pos-edit-session.test.ts`: `buildSnapshot` groups lines by `menuItemId:unitPriceCents` and captures customerName/tableLabel; `isDirty` detects item-qty/customer/table drift and false-negatives on identical state; `diffForRestore` emits correct `RestoreOp[]` for: added group, removed group, increased qty, decreased qty, unchanged, combined case, empty-cart edge, customer/table revert (per contracts/rpc-contracts.md §Internal renderer contract 2)
- [x] T003 Implement pure helpers `buildSnapshot` / `isDirty` / `diffForRestore` (+ `SessionSnapshot`, `RestoreOp` types) in `src/renderer/lib/posEditSession.ts` — no React, no rpc imports; make T002 pass (depends on T002)

**Checkpoint**: Foundation ready — helpers are unit-tested and reusable by all stories.

---

## Phase 3: User Story 1 — Open an Existing Order in the Current Sale Screen (Priority: P1) 🎯 MVP

**Goal**: Open/Edit on an editable order navigates to the existing POS tab and loads that order fully into the cart under an "Editing order #N" banner — no window or dialog opens as the editing surface (FR-001…FR-003).

**Independent Test**: Seed any editable order → Orders → search its number → click Open/Edit → POS screen shows exactly its items/totals/customer/table with banner; finalized orders still open the read-only modal.

### Tests for User Story 1 ⚠️ (write first, watch fail)

- [x] T004 [P] [US1] Create `tests/e2e/pos-edit-existing-order.e2e.spec.ts` with scenario: seed CONFIRMED-unpaid order via RPC → login cashier → Orders tab → search order number (`orders-search`) → click Open/Edit → expect NO modal (`order-detail` absent), POS screen visible (`pos-screen`), cart lines match seeded items (`cart-line`), `editing-banner` shows "Editing order #<id>", totals match (`pos-total`) — must FAIL before implementation

### Implementation for User Story 1

- [x] T005 [US1] Create in-memory handoff singleton `setPendingEditOrder(orderId)` / `consumePendingEditOrder()` in `src/renderer/lib/posEditRequest.ts` per contracts §Internal renderer contract 1 (depends on nothing)
- [x] T006 [P] [US1] In `src/renderer/components/OrdersView.tsx`: add **Open/Edit** action on cards where `canEdit(o)` → `setPendingEditOrder(o.id)` then dispatch `"nav"` CustomEvent `"pos"`; clicking non-editable cards keeps opening `OrderDetailModal` read-only (routing rule research D5)
- [x] T007 [P] [US1] In `src/renderer/components/OrderPickerModal.tsx`: selecting an editable order routes via the same handoff + nav-to-pos instead of returning it to `PosView`'s old `picked`→modal path; non-editable selection keeps existing detail-modal behavior (depends on T005)
- [x] T008 [US1] In `src/renderer/components/PosView.tsx`: mount effect consumes pending edit → `rpc("order.get")` → enter edit session (`source:"existing"`, snapshot via `buildSnapshot`) rendering cart from returned order; show `editing-banner` "Editing order #N" in place of "New sale"; if order became non-editable between click and load → error notice + clean New Sale state (depends on T003, T005; satisfies FR-002, FR-003, FR-016)
- [x] T009 [US1] Update `tests/e2e/orders-page.e2e.spec.ts` in lockstep: assertions that opening an editable order edits inside `order-detail` modal now expect POS-screen editing; read-only/finalized modal assertions unchanged; run suite green (depends on T004–T008)

**Checkpoint**: User Story 1 independently functional — orders open into POS cart with banner; no regressions elsewhere.

---

## Phase 4: User Story 2 — Modify the Loaded Order and Save Without Duplicating (Priority: P1) 🎯 MVP

**Goal**: Cashier edits items/quantities/discounts/customer info in the POS cart with live server-recomputed totals; Save/Done persists to the SAME order (id + number preserved, zero duplicates); concurrent edits are detected, never overwritten silently (FR-004…FR-008, FR-017).

**Independent Test**: Open an existing order in POS → mutate items/details → Done → re-search in Orders: same number shows updated data; total order count unchanged; second-terminal conflict surfaces reload prompt.

### Tests for User Story 2 ⚠️ (write first, watch fail)

- [x] T010 [P] [US2] Create `tests/integration/order-edit-session.test.ts`: against real Prisma/service handlers (use `tests/helpers/db.ts`) — load editable CONFIRMED order → apply addItem/removeItem/setQuantity/setCustomerInfo sequence → assert returned order keeps identical `id`, no new Order rows created, totals equal server `recompute` output; include one wrong-`expectedUpdatedAt` call asserting "modified elsewhere" rejection (must FAIL only insofar as it pins the contract the UI will rely on)

### Implementation for User Story 2

- [x] T011 [US2] In `src/renderer/components/PosView.tsx`: during edit sessions thread staleness protection through existing mutations (`add`, `removeLine`, `removeLines`, qty steppers, `applyDiscount`) by passing `expectedUpdatedAt` of last-known order state and updating it from every response; on "modified elsewhere" rejection show stale alert with Reload (`order.get`) and Discard-session options (research D4; FR-008)
- [x] T012 [US2] In `src/renderer/components/PosView.tsx`: add customer-name and table-label inputs + Save-details apply to the cart pane shown only during edit sessions, pre-filled from loaded order, calling `order.setCustomerInfo` with `expectedUpdatedAt`; `data-testid` `customer-name-input`, `table-label-input` (FR-004, FR-005; depends on T011)
- [x] T013 [US2] In `src/renderer/components/PosView.tsx`: role-gate discount UI exactly as today (`canDiscount` MANAGER/ADMIN) while editing existing orders — unauthorized roles see no discount controls (FR-015; depends on T011)
- [x] T014 [US2] In `src/renderer/components/PosView.tsx`: add **Done** action (data-testid `done-editing`) that ends the edit session and resets to clean New Sale state (persistence already incremental per research D2); after Done, dispatch refresh signal so Orders list reflects changes (FR-006, FR-009-adjacent, FR-013; depends on T011)
- [x] T015 [US2] Extend `tests/e2e/pos-edit-existing-order.e2e.spec.ts`: modify items + details in POS → Done → back to Orders → search same number → updated items/totals/table visible; navigate app-wide and assert order count did not increase (FR-006, FR-013; depends on T004, T010–T014)

**Checkpoint**: Stories 1 AND 2 work end-to-end: find → open in POS → edit → Done → verified in-place update, zero duplicates.

---

## Phase 5: User Story 3 — Discard Changes Safely (Priority: P2)

**Goal**: Discard/Cancel Changes abandons edits, leaves the stored order byte-identical to its pre-edit state, and returns POS to clean New Sale; unsaved edits warn before navigation (FR-009, FR-010).

**Independent Test**: Note stored order → open in POS → make several edits → Discard → confirm prompt → clean state; re-search: order identical to pre-edit.

### Tests for User Story 3 ⚠️ (write first, watch fail)

- [x] T016 [US3] Extend `tests/integration/order-edit-session.test.ts` (created by T010): build `diffForRestore(current, snapshot)` op list via `src/renderer/lib/posEditSession.ts`, execute it sequentially against real handlers (`setQuantity`/`removeItem`/`addItem`/`setCustomerInfo`) → assert stored row equals snapshot (same id, exact items/quantities, customer/table restored) (depends on T003, T010)

### Implementation for User Story 3

- [x] T017 [US3] In `src/renderer/components/PosView.tsx`: implement **Discard changes** action (data-testid `discard-changes`) behind `ConfirmDialog`: map `diffForRestore` ops to physical line ids via existing `groupLines`, execute sequentially over existing RPCs updating `expectedUpdatedAt` per response, then clear session to clean state; mid-restore failure shows error and allows retry without data loss (FR-009, FR-017; depends on T003, T011)
- [x] T018 [US3] In `src/renderer/components/PosView.tsx` (+ `App.tsx` nav listener if required): block silent loss — navigating tabs, starting a new sale, or opening the picker while `isDirty(current, snapshot)` prompts "Discard changes?" confirmation before proceeding; declining stays in edit session (FR-010; depends on T003, T008)
- [x] T019 [US3] Extend `tests/e2e/pos-edit-existing-order.e2e.spec.ts`: discard scenario — edit several things → Discard → confirm → clean New Sale pane → Orders search shows pristine original values (depends on T016–T018)

**Checkpoint**: Editing is risk-free: Discard provably restores originals; unsaved work is guarded.

---

## Phase 6: User Story 4 — Cancel the Whole Order with Confirmation (Priority: P2)

**Goal**: Cancel Order asks first, then flips the existing order to CANCELLED — record kept, kitchen queue cleared, audit emitted, nothing duplicated (FR-011).

**Independent Test**: Open cancellable order in POS → Cancel order → confirm → Orders shows same number CANCELLED within ~2 s; history intact; declining prompt changes nothing.

### Implementation for User Story 4

- [x] T020 [US4] In `src/renderer/components/PosView.tsx`: add **Cancel order** action (data-testid `edit-cancel-order`) to the edit-session action row behind danger `ConfirmDialog` ("Cancel this order?") → `rpc("order.cancel", { orderId })` → success notice + clean New Sale state; server-side eligibility errors (captured payments) surface verbatim (FR-011; depends on T014 for action-row placement)
- [x] T021 [US4] Extend `tests/e2e/pos-edit-existing-order.e2e.spec.ts`: cancel scenario — decline prompt (nothing changes) then accept (status badge CANCELLED on same order number in Orders search; no new orders) (depends on T020)

**Checkpoint**: Cancellation is safe, confirmed, and status-only.

---

## Phase 7: User Story 5 — Take Payment Against the Edited Order + List Freshness (Priority: P3)

**Goal**: Normal Pay Cash/Card flow completes against the loaded order id (never a second sale); Orders list reflects save/cancel/pay immediately (≤ one poll cycle) (FR-012, FR-013).

**Independent Test**: Open unpaid order in POS → add item → Pay Cash → receipt shows same order number; Orders shows PAID once with post-edit total; POS ready for fresh sale.

### Implementation for User Story 5

- [x] T022 [US5] In `src/renderer/components/PosView.tsx`: enable Pay Cash/Pay Card for editable CONFIRMED edit sessions (today they render only for DRAFT) passing the loaded `orderId` into existing `CheckoutModal`/`payment.pay`; on full payment reuse existing `handlePaid` reset → receipt modal → clean state (FR-012, FR-014; depends on T014)
- [x] T023 [US5] In `src/renderer/components/OrdersView.tsx`: trigger immediate `load()` when the view regains visibility (document visibilitychange / remount effect) in addition to the existing 2 s poll, so post-save/cancel/pay state appears instantly (SC-005; independent of other files)
- [x] T024 [US5] Extend `tests/e2e/pos-edit-existing-order.e2e.spec.ts`: pay-after-edit journey — edit → Pay Cash → tender → receipt/order-number assertion → Orders shows PAID exactly once with updated total → POS shows empty cart (depends on T022)

**Checkpoint**: Full lifecycle — find → edit → pay — completes against one order with instant list reflection.

---

## Phase 8: Polish & Cross-Cutting Concerns

**Purpose**: Whole-feature verification and cleanup

- [x] T025 Run full quality gate `npm test && npm run lint`; fix any fallout (all suites green including untouched specs)
- [x] T026 Execute manual QA checklist in `specs/005-edit-order-pos/quickstart.md` steps 1–10 (incl. concurrency spot-checks) and record outcomes
  > Recorded 2026-08-25: steps 1–10 are exercised by the automated suites — journey (steps 1–6) → `pos-edit-existing-order.e2e.spec.ts` "modify items and details then Done"; discard (7) → "Discard changes restores…"; cancel (8) → "Cancel order asks first…"; payment (9) → "paying an edited order settles the SAME order"; regression sweep (10) → `orders-page`/`pos-order`/`shell-launch` specs, all green. Human-only residue: physical two-terminal concurrency drill (covered logically by integration stale-guard tests).
- [x] T027 [P] Cleanup sweep in `src/renderer/`: remove dead `picked`→modal remnants if fully superseded, delete debug artifacts, confirm no stray `console.log`; prettier/eslint clean

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (T001)** → **Foundational (T002–T003)** → **US1 (T004–T009)** → **US2 (T010–T015)** → **US3 (T016–T019)** → **US4 (T020–T021)** → **US5 (T022–T024)** → **Polish (T025–T027)**
- US2 depends on US1 (edits happen inside the loaded session); US3 depends on US2's staleness threading (T011); US4 depends on the US2 action row (T014); US5 depends on T014. US4 and US5 are mutually independent once T014 exists.

### User Story Dependencies

- **US1**: foundational only — delivers visible value alone (order opens in POS)
- **US2**: needs US1's session shell; adds mutation UX + save semantics
- **US3**: needs US2's guarded mutation plumbing; delivers safety net
- **US4/US5**: thin slices over the completed session; independent of each other

### Parallel Opportunities

- T002 ∥ (nothing yet) → T003
- Inside US1: T006 ∥ T007 (different files, both depend only on T005)
- T010 (integration harness) ∥ US1 implementation tail
- T012 ∥ T013 ∥ T014 (distinct concerns in PosView, sequenced by reviewer preference but touchable separately)
- T023 (OrdersView refetch) ∥ T022 (PosView checkout) — different files
- T027 ∥ final gate runs

### Critical Path

T001 → T002 → T003 → T005 → T008 → T011 → T014 → T017 → T020/T022 → T025

---

## Parallel Example: User Story 1

```text
# After T005 (posEditRequest.ts) lands:
Agent A: T006 OrdersView Open/Edit wiring   (src/renderer/components/OrdersView.tsx)
Agent B: T007 OrderPickerModal routing      (src/renderer/components/OrderPickerModal.tsx)
# Both merge into T008's PosView consumption work.
```

## Parallel Example: User Story 2

```text
Agent A: T010 integration contract pinning  (tests/integration/order-edit-session.test.ts)
Agent B: T011 staleness threading           (src/renderer/components/PosView.tsx)
```

---

## Implementation Strategy

### MVP First (US1 + US2 — the two P1 stories)

1. T001 → T002 → T003 (foundation)
2. T004–T009 (US1): order opens in POS cart with banner — demoable immediately
3. T010–T015 (US2): full find → edit → Done → verify-in-place loop, zero duplicates
4. **STOP and VALIDATE**: run T004/T009/T015 specs + `npx vitest run`

### Incremental Delivery

- +US3 → discard guarantees (risk-release for staff)
- +US4 → cancellation path complete
- +US5 → payment closure + instant list freshness
- Each increment ships without breaking prior checkpoints (checkpoints enforced per phase)

### Single-Developer Order

Strictly sequential T001→T027 honors the critical path; use [P] markers only when splitting across agents/sessions.

---

## Notes

- All tasks respect the hard constraint: **zero changes** under `server/`, `electron/`, `prisma/`
- Every new user-visible control carries its `data-testid` (listed inline) — E2E specs depend on these names; do not rename ad hoc
- Commit after each checkpoint; never delete existing tests — only lockstep-update `orders-page.e2e.spec.ts` (documented intentional change)
- Avoid: reimplementing totals math client-side (forbidden — server owns money), new IPC channels, new windows/dialogs as edit surfaces
