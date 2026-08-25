# Research: 005-edit-order-pos

Phase 0 output. Every question raised by the spec/plan was resolved by direct inspection of the codebase on branch `005-edit-order-pos` (2026-08-25). No NEEDS CLARIFICATION items remain; no external research was required because the feature mandates reuse of existing mechanisms.

## D1 — Editing surface: reuse `PosView`, do not build a new component/window

- **Decision**: Load the selected order into the existing `PosView` cart. `OrderDetailModal` loses its editing role for this flow but remains as the read-only viewer for finalized orders.
- **Rationale**: Spec FR-001 requires exactly this; `PosView` already renders grouped lines, qty steppers, removal, discounts (role-gated), totals, and hosts `CheckoutModal`. The app is single-`BrowserWindow` by design (`electron/main.ts` creates one window); "separate window" in today's UX is the modal dialog.
- **Alternatives considered**:
  - New dedicated `OrderEditView` page — rejected: duplicates cart/totals/payment UI and violates FR-007 (no duplicated logic).
  - Keep modal editor — rejected: fails acceptance criterion "loads inside the existing POS screen".

## D2 — Edit-session persistence model: live-persist per operation + snapshot-based Discard

- **Decision**: Keep the existing write-through model (each add/remove/re-quantify/customer-info call persists immediately via RPC). Introduce a renderer-side _session snapshot_ taken at load time; **Discard changes** replays inverse operations (`removeItem` for added lines, `setQuantity` back to snapshotted quantities, `addItem` for removed lines) through the same RPCs to restore the stored order to its snapshot; **Save/Done** simply ends the session.
- **Rationale**: The backend is already the source of truth for totals (`recompute` → `computeTotals`) and enforces editability/staleness per operation. A staged client buffer would require reimplementing totals math or deferring validation — both violate FR-007 and the money-math gate. Snapshot-replay gives FR-009's guarantee ("original order unchanged after discard") using only existing update mechanisms, which the spec explicitly permits ("Use the existing backend/API/database update mechanism wherever available").
- **Alternatives considered**:
  - Client-side staging buffer replayed on Save — rejected: duplicates business rules client-side, breaks live-totals expectation (FR-005) unless totals are recomputed locally (forbidden), and complicates staleness handling.
  - Discard = reload stored order into cart without restoring — rejected: leaves mutations persisted, violating FR-009.

## D3 — Cross-view handoff: in-memory pending-edit singleton

- **Decision**: New tiny module `src/renderer/lib/posEditRequest.ts` exposing `setPendingEditOrder(orderId: number)` / `consumePendingEditOrder(): number | null` backed by a module-level variable. `OrdersView` (and `OrderPickerModal`) call the setter then dispatch the existing `"nav"` DOM event to `"pos"`; `PosView` consumes it in a mount effect.
- **Rationale**: `App.tsx` swaps views on tab change (`src/renderer/App.tsx:138-161`), so `PosView` unmounts when the user is on Orders — event-listener-only handoff would fire before remount. A module singleton survives remount, needs no new dependencies, no storage, and dies with the window (correct scope for a single-window desktop app).
- **Alternatives considered**:
  - CustomEvent detail payload only — rejected: listener isn't mounted yet during view swap.
  - `sessionStorage` — rejected: unnecessary persistence; stale-request risk across logins.
  - Lifting cart state into `App` — rejected: large refactor of working code; violates "smallest clean change".

## D4 — Concurrency & staleness: adopt `expectedUpdatedAt` + stale-reload pattern

- **Decision**: While an edit session is active, every mutation passes `expectedUpdatedAt` from the last known order state (pattern already proven in `OrderDetailModal.apply()`). On the "modified elsewhere" error, show the existing-style stale banner offering Reload / Discard session.
- **Rationale**: Satisfies FR-008 without any backend work — `assertFresh()` (server/services/order.service.ts:239) already rejects mismatched timestamps transactionally. Reuses established UX so behaviour is consistent between surfaces.
- **Alternatives considered**: Polling the order while editing — rejected: extra IPC traffic, race-prone, redundant given per-op guard.
- **Mid-session terminal transitions** (order paid/cancelled elsewhere): next mutation throws the existing expected error ("This order can no longer be edited." / cancel rules); PosView surfaces it and ends/blocks the session safely — matches Edge Cases in spec; no new detection mechanism needed beyond the error path.

## D5 — Routing rule: editable → POS cart, finalized → read-only modal

- **Decision**: Use the existing pure helper `canEdit()` (`src/renderer/lib/orderStatus.ts:76`, mirrors server `assertContentEditable`). Cards/picker entries for editable orders get Open/Edit → POS; finalized orders open `OrderDetailModal` read-only as today.
- **Rationale**: Single definition of editability shared by both surfaces already exists; server re-validates authoritatively on every mutation, so a stale client decision can never corrupt data.
- **Alternatives considered**: Always route to POS and show read-only there — rejected: payment history/kitchen info display would need duplicating into PosView for zero user value.

## D6 — Backend surface: zero changes

- **Decision**: No new RPC handlers, no service changes, no schema changes, no Express routes, no preload additions. Feature consumes: `order.get`, `order.addItem`, `order.removeItem`, `order.setQuantity`, `order.setCustomerInfo`, `order.setDiscountTax`, `order.cancel`, `payment.pay`, `menu.list`, `order.listDay`.
- **Rationale**: Verified against `server/rpc/index.ts` registry (roles: `CASHIER_PLUS` for all mutations, discount restriction inside `setDiscountAndTax`, audit emitted by `cancel/setQuantity/setCustomerInfo`) and `server/services/order.service.ts`. Spec's technical requirement to reuse existing mechanisms is satisfied literally.
- **Alternatives considered**: Generic `PUT /orders/:id` style bulk-update endpoint — rejected: does not exist, would duplicate granular logic, contradicts spec ("wherever available" — granular ops are available).

## D7 — Orders list freshness after save/cancel/pay

- **Decision**: Rely on `OrdersView`'s existing 2-second polling loop plus refetch-on-action; additionally trigger one immediate `load()` when OrdersView regains visibility after a POS edit session (cheap, deterministic — satisfies SC-005's "≤ 5 s").
- **Rationale**: Mechanism already exists and was accepted in feature 004; adding focus-refetch removes the worst-case wait at negligible cost.
- **Alternatives considered**: Push/event-bus invalidation from main process — rejected: over-engineering for a 2 s poll target that already exists.

## D8 — Testing strategy

- **Decision**:
  - **Unit (Vitest)**: `pos-edit-session` pure helpers — snapshot building from lines, diff→operation list, dirty detection, including empty-cart and duplicate-line groupings.
  - **Integration (Vitest + real SQLite)**: drive the real RPC handlers through a load→mutate→discard(restore) cycle and assert the stored row equals the snapshot (id, items, customer/table); plus confirm/save semantics preserve identity.
  - **E2E (Playwright)**: new spec covering the acceptance journey (search #1500 → open/edit lands in POS with banner → modify items/details → Done → search again shows updated state, no duplicate orders); update `orders-page.e2e.spec.ts` in lockstep where it asserts modal-based editing of confirmed orders.
- **Rationale**: Mirrors repo layering (pure lib → service-level integration → Electron E2E) used by features 003–004; lockstep-update policy documented in plan Complexity Tracking.
- **Alternatives considered**: Snapshot-testing component trees — rejected: not used anywhere in repo.

## Resolved unknowns

| Unknown from Technical Context              | Resolution                                                   |
| ------------------------------------------- | ------------------------------------------------------------ |
| How to move an orderId from Orders → POS    | D3 (in-memory singleton + existing nav event)                |
| Meaning of "Save" under write-through model | D2 (session end; persistence already incremental)            |
| Meaning of "Discard restores original"      | D2 (snapshot + inverse-op restore via existing RPCs)         |
| Concurrent-edit safety                      | D4 (existing `expectedUpdatedAt` guard reused renderer-side) |
| Where read-only viewing lives               | D5 (unchanged OrderDetailModal)                              |
| Any backend/schema/API work                 | D6 (none)                                                    |
| Orders list refresh mechanics               | D7 (existing polling + focus refetch)                        |
| Test coverage shape                         | D8                                                           |
