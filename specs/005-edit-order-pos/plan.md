# Implementation Plan: Edit Existing Order in Current Sale Screen

**Branch**: `005-edit-order-pos` | **Date**: 2026-08-25 | **Spec**: [spec.md](./spec.md)
**Input**: Feature specification from `/specs/005-edit-order-pos/spec.md`

## Summary

Make the existing POS/New Sale screen (`PosView`) the single editing surface for any editable order. From the Orders screen, opening an editable order hands its ID to `PosView` (via an in-memory pending-edit handoff + tab navigation — no new windows), which loads it with `order.get` into the cart, shows an "Editing order #N" banner with customer/table fields, and lets staff add/remove/re-quantify items, adjust discounts (role-gated as today), update customer info, and pay — every mutation riding the **existing** granular RPCs (`order.addItem/removeItem/setQuantity/setCustomerInfo/setDiscountTax`, `order.cancel`, `payment.pay`) with `expectedUpdatedAt` staleness guards adopted from `OrderDetailModal`. Because mutations persist immediately, "Discard changes" restores the stored order to a load-time snapshot by replaying inverse operations through the same RPCs; "Save/Done" simply ends the session (data already persisted in place, original order number preserved). Finalized orders remain read-only in the existing detail modal; `OrderPickerModal` selection routes editable orders to the cart too. **Zero backend, schema, or dependency changes** — renderer-only, additive.

## Technical Context

**Language/Version**: TypeScript 5.6 strict mode; Node.js 20 LTS; Electron 31.7
**Primary Dependencies**: React 18.3, Vite 5.4, Prisma 5.20 (untouched), Express 4.21 (health route only), Vitest 2.1, Playwright 1.47 — **no new dependencies added**
**Storage**: SQLite (`app.db`) via Prisma — **no schema changes** (schema stays at v3 from feature 004)
**Testing**: Vitest (unit/integration) + Playwright Electron driver (E2E); one existing E2E spec updated in lockstep for intentional routing change
**Target Platform**: Windows 10/11 desktop POS; 1366×768 / 1440×900 / 1920×1080
**Project Type**: Desktop app (Electron main + React renderer over whitelisted IPC `"rpc"` channel)
**Performance Goals**: Search→editable order loaded in cart ≤ 2 clicks / ≤ 2 s (SC-001); totals reflect within 1 s of any mutation (SC-004 — server round-trip per op, as today); discard → clean state ≤ 1 s after restore ops (SC-003); orders list shows new state ≤ one 2 s poll cycle after save/cancel/pay (SC-005)
**Constraints**: Additive-only renderer changes; zero new IPC channels/preload methods; all money math stays server-side via existing `computeTotals`/`recompute`; finalized orders read-only; cancelled records never deleted; no duplication of order-management logic; existing New Sale flow byte-for-byte unchanged when no edit session is active (FR-014)
**Scale/Scope**: ~2 new renderer lib modules (pending-edit handoff, snapshot/diff helpers) + modifications to `PosView.tsx`, `OrdersView.tsx`, `OrderPickerModal.tsx`; **0 server file changes**; tests: 1–2 new unit files, 1 integration file (snapshot restore), 1 E2E spec added, 1 updated in lockstep

## Constitution Check

_GATE: Must pass before Phase 0 research. Re-check after Phase 1 design._

`.specify/memory/constitution.md` contains template placeholders — no ratified principles or numeric gates exist to enforce. Gates are therefore evaluated against repository conventions (features 001–004, ADR-0001 rpc-over-IPC + versioned-DDL bootstrap) and the spec's binding constraints:

| Gate (repo convention)                                       | Status                                                                                                                                                                                   |
| ------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Spec bounded, acceptance criteria defined                    | PASS (spec §User Stories US1–US5, §Success Criteria SC-001…007)                                                                                                                          |
| Reuse existing models/services; no parallel architecture     | PASS (every mutation uses existing RPC handlers verbatim; no new order logic anywhere — FR-007; zero server changes)                                                                     |
| Financial math unchanged                                     | PASS (all recalculation remains in server `recompute`/`computeTotals`; renderer only renders returned values, exactly as PosView does today)                                             |
| Role guards on operations                                    | PASS (unchanged registry roles; discount MANAGER/ADMIN rule enforced server-side and mirrored in UI as today)                                                                            |
| Tests mandatory; never deleted to pass                       | PASS (new unit/integration/E2E specs added; `orders-page.e2e.spec.ts` updated in lockstep only because this feature intentionally reroutes editable-order edits from modal → POS screen) |
| Security posture: contextIsolation, whitelisted preload only | PASS (**zero** new IPC channels or preload methods; everything rides existing `"rpc"` channel; handoff is renderer-in-memory only)                                                       |
| Schema change justified & migrated                           | PASS — N/A (**no schema change**)                                                                                                                                                        |
| Partial-failure safety for persistent actions                | PASS (mutations already transactional; `expectedUpdatedAt` stale-guard reused so concurrent edits are rejected, never silently overwritten — FR-008)                                     |
| Existing workflow preserved                                  | PASS (no edit session ⇒ PosView code paths identical to current behavior; DRAFT flow untouched)                                                                                          |

Post-design re-check (after Phase 1): **PASS** — the single intentional behavior change (Open/Edit routes editable orders to the POS screen instead of `OrderDetailModal`) is recorded below.

## Project Structure

### Documentation (this feature)

```text
specs/005-edit-order-pos/
├── plan.md                  # This file
├── research.md              # Phase 0 output — decisions D1–D8
├── data-model.md            # Phase 1 output — entities + edit-session model
├── contracts/
│   └── rpc-contracts.md     # Phase 1 output — reused RPC contracts + internal handoff contract
├── quickstart.md            # Phase 1 output — run/test/manual-QA guide
└── tasks.md                 # Phase 2 output (/sp.tasks — NOT created here)
```

### Source Code (repository root)

```text
src/renderer/
├── App.tsx                              # unchanged (tab switch already unmounts/remounts views)
├── components/
│   ├── PosView.tsx                      # MODIFIED: consume pending-edit request on mount;
│   │                                    #   load order via order.get; "Editing order #N" banner;
│   │                                    #   customer/table inputs (edit sessions);
│   │                                    #   pass expectedUpdatedAt on mutations;
│   │                                    #   edit-session action row (Done · Discard changes ·
│   │                                    #   Cancel order w/ ConfirmDialog) alongside Pay buttons
│   ├── OrdersView.tsx                   # MODIFIED: Open/Edit on editable card → write pending-edit
│   │                                    #   request + nav("pos"); read-only view keeps modal
│   └── OrderPickerModal.tsx             # MODIFIED: selecting editable order → same handoff
│                                        #   instead of opening OrderDetailModal
└── lib/
    ├── posEditRequest.ts                # NEW tiny module: setPendingEditOrder/consumePendingEditOrder
    │                                    #   (in-memory singleton, survives view remount)
    ├── posEditSession.ts                # NEW pure helpers: buildSnapshot, diffSnapshot→ops,
    │                                    #   isDirty (unit-testable, no React, no RPC imports)
    └── orderStatus.ts                   # unchanged (canEdit reused)

server/                                  # ZERO CHANGES — all RPCs, guards, audit, totals reused as-is
electron/                                # ZERO CHANGES — single BrowserWindow preserved
prisma/                                  # ZERO CHANGES — schema v3 stands

tests/
├── unit/pos-edit-session.test.ts        # NEW: snapshot/diff/isDirty pure helpers
├── integration/order-edit-session.test.ts # NEW: replayed restore-ops return stored order to snapshot
└── e2e/
    ├── pos-edit-existing-order.e2e.spec.ts # NEW: full AC workflow (search→open→edit→save→verify)
    └── orders-page.e2e.spec.ts          # UPDATED lockstep: editable-order open now lands in POS
```

**Structure Decision**: Renderer-only feature inside the existing single-window shell; backend untouched because every required capability (fetch, granular mutate, concurrency guard, cancel, pay, audit) already exists behind named RPC handlers (research D6).

## Complexity Tracking

> No constitution violations to justify. One intentional UX behavior change is documented here per repo convention:

| Intentional change                                                                               | Why needed                                                              | Alternative rejected                                                         |
| ------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| Open/Edit on an editable order now navigates to POS instead of opening `OrderDetailModal` editor | This IS the feature (spec FR-001: sale screen is the only edit surface) | Keeping modal for edits would preserve old behavior and fail acceptance test |

`OrderDetailModal` remains fully functional for read-only inspection of finalized orders (and stays wired in `OrdersView`/`PosView`), so nothing is deleted — routing changes only.
