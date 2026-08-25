# Implementation Plan: Orders Management Page & Kitchen UI Removal

**Branch**: `004-orders-management` | **Date**: 2026-08-25 | **Spec**: [spec.md](./spec.md)
**Input**: Feature specification from `/specs/004-orders-management/spec.md`

## Summary

Replace the renderer-side Kitchen surface with a full **Orders** management page and POS order-editing, on top of the existing order architecture with additive-only backend changes. The Orders page shows today's orders in every status (pending/preparing/completed/cancelled) as cards with live summary counts, instant client-side search by order number/customer/table, and a complete detail view; preparing orders expose the existing kitchen-status advance controls so kitchen staff keep a workstation. From POS, an **Orders** button opens a searchable picker that leads to the same detail view where pending/preparing orders can be edited — add/remove lines, set quantities, capture customer/table info — with totals recalculated exclusively by the existing `computeTotals` service path, saving to the _same_ order. Backend additions: one day-listing RPC, two mutation RPCs (`order.setQuantity`, `order.setCustomerInfo`), an editing-window extension (DRAFT → DRAFT + CONFIRMED-unpaid), optional `expectedUpdatedAt` optimistic-concurrency parameters, audit events on new mutations, and one additive nullable-column schema migration delivered via the repo's versioned-DDL bootstrap (ADR-0001). The Kitchen nav entry, default tab, view component, and POS "Kitchen" copy are removed; `kitchen.board`/`kitchen.advance` RPCs remain (Dashboard card + Orders-page advancing still consume them).

## Technical Context

**Language/Version**: TypeScript 5.6 strict mode; Node.js 20 LTS; Electron 31.7
**Primary Dependencies**: React 18.3, Vite 5.4, Prisma 5.20, Express 4.21 (health route only), Vitest 2.1, Playwright 1.47 — **no new dependencies added**
**Storage**: SQLite (`app.db`) via Prisma — additive only: two nullable columns on `Order` (`customerName`, `tableLabel`) via versioned-DDL bootstrap upgrade (schema v2 → v3); no table changes, no relationship changes, no data backfill required
**Testing**: Vitest (unit/integration) + Playwright Electron driver (E2E); existing specs updated only in lockstep with behavior/markup changes mandated by this feature
**Target Platform**: Windows 10/11 desktop POS; optimized for 1366×768, 1440×900, 1920×1080 (min window 800×600 preserved)
**Project Type**: Desktop app (Electron main process + React renderer over whitelisted IPC bridge)
**Performance Goals**: Search results as user types ≤ 1 s at 150+ orders (SC-001); status/summary reflection ≤ 2 s after any change via 2 s polling + refetch-after-action (SC-002); detail modal opens ≤ 2 s (SC-007); edit-and-save flow ≤ 60 s (SC-003)
**Constraints**: Additive-only IPC/RPC changes; integer-cents money math untouched (all recalculation flows through existing `computeTotals`); completed/paid/refunded orders read-only; cancelled records never deleted; existing Playwright assertions updated only in lockstep; no redesign of unrelated screens
**Scale/Scope**: 1 new page + 2 new modals + 1 shared lib module (renderer); 3 additive RPC registry entries; 1 service extension; 1 schema-version upgrade; 4 test files added, 2 updated in lockstep

## Constitution Check

_GATE: Must pass before Phase 0 research. Re-check after Phase 1 design._

`.specify/memory/constitution.md` contains template placeholders — no ratified principles or numeric gates exist to enforce. Gates are therefore evaluated against the repository's established conventions (features 001–003, ADR-0001 rpc-over-ipc + versioned DDL bootstrap) and the spec's binding constraints:

| Gate (repo convention)                                       | Status                                                                                                                                                                  |
| ------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Spec bounded, acceptance criteria defined                    | PASS (spec §User Stories, §Success Criteria SC-001…007)                                                                                                                 |
| Reuse existing models; no parallel architecture              | PASS (all reads/writes target existing `Order`/`OrderItem`; no duplicate order system; FR-021)                                                                          |
| Financial math unchanged                                     | PASS (line/tax/total recomputation only via existing `computeTotals`/`recompute` path; display uses existing `formatPkr`)                                               |
| Role guards on sensitive/new operations                      | PASS (`order.listDay` ALL (replaces `kitchen.board`'s ALL access for staff), `order.setQuantity`/`order.setCustomerInfo` CASHIER_PLUS; discount manager rule untouched) |
| Tests mandatory; never deleted to pass                       | PASS (lockstep updates limited to two files whose pinned behavior this feature intentionally changes — documented below)                                                |
| Security posture: contextIsolation, whitelisted preload only | PASS (**zero** new IPC channels or preload methods; everything rides the existing `"rpc"` channel)                                                                      |
| Schema change justified & migrated                           | PASS (two nullable columns; versioned-DDL upgrade per ADR-0001 — see Complexity Tracking)                                                                               |
| Partial-failure safety for persistent actions                | PASS (mutations transactional like existing ones; stale-edit rejection prevents silent overwrite)                                                                       |

Post-design re-check (after Phase 1): **PASS** — the two intentional behavior changes (editing window extension; schema v3 columns) are recorded in Complexity Tracking.

## Project Structure

### Documentation (this feature)

```text
specs/004-orders-management/
├── plan.md                  # This file
├── research.md              # Phase 0 output — decisions D1–D10
├── data-model.md            # Phase 1 output — status mapping + schema delta
├── contracts/
│   └── rpc-contracts.md     # Phase 1 output — additive RPC contracts
├── quickstart.md            # Phase 1 output — run/test/manual-QA guide
└── tasks.md                 # Phase 2 output (/sp.tasks — NOT created here)
```

### Source Code (repository root)

```text
src/renderer/
├── App.tsx                           # MODIFIED: NAV kitchen→orders entry, DEFAULT_TAB.KITCHEN→"orders",
│                                     #   switch case "orders"→OrdersView, drop FlameIcon/KitchenView imports
├── components/
│   ├── ui/icons.tsx                  # MODIFIED: + ClipboardListIcon (additive inline SVG, FlameIcon stays)
│   ├── KitchenView.tsx               # DELETED (renderer-only removal; server kitchen.* RPCs stay)
│   ├── OrdersView.tsx                # NEW sidebar page: summary strip, search, queue list, cancel action,
│   │                                 #   status-advance control for preparing orders (uses kitchen.advance)
│   ├── OrderDetailModal.tsx          # NEW shared details/editor modal (read-only vs editable modes)
│   └── OrderPickerModal.tsx          # NEW POS entry: search + select today's order → OrderDetailModal
├── components/PosView.tsx            # MODIFIED: toolbar "+ Orders" button (nav-event to picker),
│                                     #   "Confirm → Kitchen"→"Confirm order", notice copy de-kitchened
└── lib/orderStatus.ts                # NEW pure helpers: status bucket mapping, business-day range,
                                      #   queue search filter, summary counts (unit-testable, no React)

server/
├── services/order.service.ts         # MODIFIED additively:
│                                     #   + listTodayOrders(), setQuantity(), setCustomerInfo()
│                                     #   ~ addItem/removeItem guard: DRAFT → DRAFT|CONFIRMED (unpaid)
│                                     #   ~ optional expectedUpdatedAt param on line mutations (stale guard)
│                                     #   ~ cancelOrder/setQuantity/setCustomerInfo emit recordAudit
└── rpc/index.ts                      # MODIFIED: + order.listDay (ALL), order.setQuantity (CASHIER_PLUS),
                                      #   order.setCustomerInfo (CASHIER_PLUS); nothing removed

server/services/db-init.service.ts    # MODIFIED: SCHEMA_VERSION 2→3 + idempotent upgrade step
│                                     #   (ALTER TABLE Order ADD COLUMN customerName/tableLabel) for
│                                     #   markerVersion < 3; fresh installs get columns via base DDL

prisma/schema.prisma                  # MODIFIED: Order +customerName String?, +tableLabel String?

tests/
├── unit/order-status.test.ts                 # NEW: bucket mapping, day range, search filter, counts
├── integration/order-day-list.test.ts        # NEW: day scoping, inclusion of all statuses, shape
├── integration/order-editing.test.ts         # NEW: confirmed-order edits pre-payment, blocked post-
│                                             #   payment/completion, setQuantity recompute, stale rejection,
│                                             #   cancel preserves items, audit rows written
├── integration/orders.test.ts                # LOCKSTEP: /draft/i guard assertion now asserts CONFIRMED
│                                             #   edits succeed until payment (behavior change is the feature)
└── e2e/
    ├── shell-launch.e2e.spec.ts              # LOCKSTEP: nav arrays Kitchen→Orders; kitchen1 → ["Orders"]
    ├── kitchen-board.e2e.spec.ts             # REPLACED by orders-page.e2e.spec.ts (same ticket-flow
    │                                         #   coverage exercised through the Orders page surface)
    └── orders-page.e2e.spec.ts               # NEW: create→queue/summary/search/details/edit/cancel/read-only
```

**Structure Decision**: Existing flat `components/` layout preserved; cross-cutting pure logic extracted into `lib/orderStatus.ts` so status mapping/search/day-scope rules are unit-testable without React. All server work stays inside the existing `order.service.ts` + registry pattern; the schema upgrade lives in the audited `db-init.service.ts` per ADR-0001 rather than introducing a parallel `prisma/migrations` directory.

## Complexity Tracking

> Two justified deviations from the additive-only posture:

| Violation                                                                                      | Why Needed                                                                                                                                                                                                                                                    | Simpler Alternative Rejected Because                                                                                                                                                                                  |
| ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Editing-window extension: line mutations allowed on CONFIRMED orders (until captured payments) | Spec FR-012 mandates editing "pending **or preparing**" orders; today `addItem`/`removeItem` hard-block anything but DRAFT (`orders.test.ts:67` pins it), so the example flow ("remove 1 Biryani from a sent order") is impossible without widening the guard | Restricting edits to DRAFT-only satisfies the letter of "reuse existing APIs" but silently drops half of US4/FR-012; widening one guard reuses every existing calculation/payment-safety mechanism                    |
| Schema v2→v3 upgrade step in `db-init.service.ts` (+2 nullable columns)                        | FR-004/FR-008 require customer/table info "when available"; no such fields exist anywhere on `Order`, and notes-field encoding would be unsearchable/unvalidable                                                                                              | Notes-field convention ("Customer: X / Table Y") avoids schema change but breaks search-by-name (FR-008), has no validation, and corrupts free-form notes; ADR-0001's versioned DDL exists exactly for this evolution |

Lockstep test updates are not deviations from "tests mandatory" — they are the documented consequence of the first row: `orders.test.ts` asserts the old guard message, `shell-launch.e2e.spec.ts` asserts the old nav list. Both files gain coverage; none is deleted or weakened.
