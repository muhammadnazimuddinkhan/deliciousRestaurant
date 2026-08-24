---
description: "Task list for 003-pos-ui-redesign implementation"
---

# Tasks: Professional UI/UX Redesign with PKR Currency and Dual-Copy Receipts

**Input**: Design documents from `/specs/003-pos-ui-redesign/`
**Prerequisites**: plan.md âœ… | spec.md âœ… | research.md âœ… | data-model.md âœ… | contracts/ âœ… | quickstart.md âœ…

**Tests**: Included â€” the feature specification explicitly requires them (spec FR-037/FR-038, Testing Requirements). Test tasks are written to FAIL first within each story.

**Organization**: Tasks grouped by user story (US1â€“US7 from spec.md, priority order P1â†’P3). Backend work is strictly additive and lives inside the story phase it serves (contracts/ map: `receipt:print`+settings RPCsâ†’US3, `report.recentOrders`â†’US5).

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies on incomplete tasks)
- **[Story]**: Which user story this task belongs to (US1â€¦US7 per spec.md)
- Exact file paths included in every description

## Path Conventions

Desktop Electron app (single repo): renderer in `src/renderer/`, main process in `electron/`, services/RPC in `server/`, tests in `tests/{unit,integration,e2e}/` â€” per plan.md Project Structure.

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Establish a green baseline and scaffolding before any redesign work.

- [x] T001 Verify pre-redesign baseline is green: run `npm test` and `npm run lint`; record results as the regression reference (business assertions in existing tests must remain untouched throughout the feature)
- [x] T002 Create scaffolding directories with index barrels: `src/renderer/lib/`, `src/renderer/styles/`, `src/renderer/components/ui/`

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Design system, shared primitives, and the centralized PKR formatter â€” every user story depends on these.

**âš ï¸ CRITICAL**: No user story work may begin until this phase completes.

- [x] T003 [P] Create design tokens in `src/renderer/styles/tokens.css`: color palette evolved from current cream/red/green (research D9), type scale (Segoe UI + Consolas receipt stack), spacing/radius/shadow scales, focus/disabled/error state variables, reduced-motion support (transitions â‰¤200ms)
- [x] T004 [P] Create base stylesheet `src/renderer/styles/base.css`: minimal reset, typography, WCAG-AA body contrast, global `:focus-visible` ring, styled replacements for default button/input/select appearances
- [x] T005 [P] Write failing unit tests for the PKR formatter in `tests/unit/currency.test.ts`: whole (`Rs. 1,500`), fractional (`Rs. 1,250.50`), large (`Rs. 25,000`), negative-signed (`Rs. -50`), zero, and `parseRupeesToCents` round-trip equal to existing service expectations
- [x] T006 Implement centralized formatter `src/renderer/lib/currency.ts` exporting `formatPkr`, `formatPkrSigned`, `parseRupeesToCents` per research D1 until T005 passes (this becomes the ONLY currency formatting site in the codebase)
- [x] T007 [P] Build shared UI primitives in `src/renderer/components/ui/`: `Button.tsx`, `Input.tsx`, `Select.tsx`, `Card.tsx`, `Table.tsx`, `Badge.tsx`, `Spinner.tsx`, `EmptyState.tsx`, `ErrorState.tsx`, `SearchField.tsx`, `icons.tsx` (inline SVG set) â€” styled exclusively from tokens
- [x] T008 Build overlay primitives in `src/renderer/components/ui/`: `Modal.tsx` (focus trap, Escape handling, stacking), `ConfirmDialog.tsx` (destructive-action confirmation), `Toast.tsx` (queue-based provider + hook, error/success variants)
- [x] T009 [P] Extract Electron launch + first-run admin bootstrap into reusable fixture `tests/e2e/helpers/app.ts` (pure refactor of the inline boilerplate in `tests/e2e/shell-launch.e2e.spec.ts`; existing spec assertions/selectors MUST NOT change)
- [x] T010 Wire layered stylesheets into `src/renderer/main.tsx` (import `tokens.css`, `base.css` ahead of legacy `styles.css` so both coexist during migration; legacy removal happens in T050)

**Checkpoint**: Foundation ready â€” user story implementation can begin. `formatPkr` replaces all future money rendering.

---

## Phase 3: User Story 1 â€” Cashier sells on a professional PKR POS screen (Priority: P1) ðŸŽ¯ MVP

**Goal**: Fully redesigned POS: search, category chips, item cards with `Rs.` prices, cart with steppers/remove, live `Rs.` totals, guarded discount, confirmed clear.

**Independent Test**: Sign in as CASHIER â†’ browse/search items â†’ build a 3-item order across 2 categories â†’ adjust quantities â†’ verify every amount renders `Rs.`-prefixed and equals legacy-computed values; unavailable items disabled; clear asks confirmation.

### Tests for User Story 1 âš ï¸ (write first, watch them fail)

- [x] T011 [P] [US1] Write failing E2E `tests/e2e/pos-order.e2e.spec.ts` using `helpers/app.ts`: asserts PKR-formatted prices/totals (via `data-testid` hooks), search filtering, quantity stepping, disabled unavailable items, and clear-order confirmation dialog

### Implementation for User Story 1

- [x] T012 [US1] Redesign POS layout in `src/renderer/components/PosView.tsx`: two-pane cashier grid using ui primitives â€” category chip row, item card grid showing name + `formatPkr(priceCents)` + availability styling (disabled state per FR-013)
- [x] T013 [US1] Add instant client-side search to `PosView.tsx` via `ui/SearchField` filtering items by name without reload (FR-013)
- [x] T014 [US1] Rebuild cart panel in `PosView.tsx`: per-line quantity increment/decrement + remove, totals block rendering subtotal/discount/tax (with `(bps/100)%` label)/grand total through `formatPkr`; preserve `data-testid="pos-total"` and all existing `order.*` RPC calls verbatim (FR-014)
- [x] T015 [US1] Complete POS behaviors in `PosView.tsx`: role-gated discount input labeled "(Rs.)" parsed by `parseRupeesToCents` with mandatory reason (manager/admin), Clear-order via `ConfirmDialog`, pay-action disabled states, loading/error/empty states via primitives (FR-015/016/034)
- [x] T016 [US1] Validate Story 1 checkpoint: T011 passes; manual 1366Ã—768 pass; zero `$` visible on POS screen (SC-002 interaction budget â‰¤20 clicks for 3-item sale)

**Checkpoint**: US1 delivers a standalone usable modern POS (MVP).

---

## Phase 4: User Story 2 â€” Checkout with correct change (Priority: P1)

**Goal**: Professional payment modal: order number, lines, `Rs.` totals, cash/card, live change, preserved split/partial semantics.

**Independent Test**: On a `Rs. 1,430` order, tender `Rs. 1,500` cash â†’ Change `Rs. 70` displays before confirming; card path needs no tendered/change; partial payments show outstanding correctly; insufficient-tender rejection leaves no partial state.

### Tests for User Story 2 âš ï¸

- [x] [P] [US2] Write failing E2E checkout assertions in `tests/e2e/pos-order.e2e.spec.ts` (new describe block): live change calculation string, card-path field absence, rejection message surfacing

### Implementation for User Story 2

- [x] [US2] Build `src/renderer/components/CheckoutModal.tsx`: order number, itemized lines, `Rs.` totals via `formatPkr`, method selector (CASH/CARD only), tendered input with display-only live change computation, outstanding-balance display for split/partial flows (FR-018)
- [x] [US2] Integrate modal into `src/renderer/components/PosView.tsx`: pay actions open `CheckoutModal`; existing `payment.pay` payload shapes (including multi-tender arrays) pass through unmodified; successful response object â€” now including the previously discarded `receipt` field â€” is forwarded via callback for US3 consumption (FR-019)
- [x] [US2] Surface payment rejections (tendered < due, double-payment) through `Toast`/`ErrorState` without corrupting order state; verify against existing integration semantics (FR-024 precedent)

**Checkpoint**: Stories 1+2 work together; payment flow unchanged numerically.

---

## Phase 5: User Story 3 â€” Dual-copy receipts: preview, print, Print Both (Priority: P1)

**Goal**: Post-payment receipt preview with labeled CASHIER COPY and CUSTOMER COPY, sequential printing, resilient failure paths, settings-backed restaurant identity.

**Independent Test**: Pay an order â†’ preview opens â‰¤2s showing both labeled copies with all fields in `Rs.` â†’ Print Both submits cashier-first then customer â†’ offline printer yields per-copy recoverable error while the sale stays recorded â†’ Close/Skip resets POS cleanly.

### Tests for User Story 3 âš ï¸

- [x] T021 [P] [US3] Write failing unit tests `tests/unit/receipt-mapping.test.ts`: builder produces cashier+customer copies from a real `payment.pay` receipt payload; both carry their banner labels; every monetary string starts `Rs.`; blank profile fields omitted (FR-021/022)
- [x] T022 [P] [US3] Write failing integration tests `tests/integration/settings.test.ts`: `getProfile` returns defaults ("Delicious Restaurant", blanks), `updateRestaurantProfile` enforces length limits/trims and persists via `ApplicationSetting` keys (contracts compliance)

### Implementation for User Story 3

- [x] T023 [US3] Implement `server/services/settings.service.ts`: `getRestaurantProfile` (merge defaults) and `updateRestaurantProfile` (validate name â‰¤60 required, address/phone/footer â‰¤200 optional, trim) over existing `ApplicationSetting` key/value rows â€” no schema change (research D4)
- [x] T024 [US3] Register additive RPC entries in `server/rpc/index.ts`: `settings.getProfile` (ALL roles) and `settings.updateRestaurantProfile` (ADMIN/MANAGER) exactly per `specs/003-pos-ui-redesign/contracts/rpc-and-ipc-contracts.md`
- [x] T025 [US3] Implement `src/renderer/lib/receipt.ts`: map `payment.pay` result â†’ two `ReceiptCopy` view models (header/identity, order metadata, cashier, lines, totals block, payments block, footer) using `formatPkr` only (until T021 passes)
- [x] T026 [US3] Create receipt presentation: `src/renderer/styles/receipt.css` (72â€“80mm single column, monospace, print-safe) + `src/renderer/components/ReceiptDocument.tsx` rendering one copy with visible banner (**CASHIER COPY** / **CUSTOMER COPY**) and a self-contained serialized-HTML variant for the print path (research D2; FR-021/022 field sets)
- [x] T027 [US3] Build `src/renderer/components/ReceiptPreviewModal.tsx`: auto-opens after payment, copy switcher, actions Print Cashier Copy / Print Customer Copy / Print Both Copies / Close-Skip; Close resets POS to empty order; per-copy failures raise non-blocking retry toast (FR-020/023/024)
- [x] T028 [US3] Implement `electron/print.ts`: hidden-BrowserWindow sequential printer per contract â€” load copy HTML, await `webContents.print({silent, deviceName?}, callback)` per copy before next, return `{results:[{id, ok, failureReason?}]}`, reject malformed payloads before window creation, zero DB access (research D3; FR-023)
- [x] T029 [US3] Register `"receipt:print"` handler in `electron/main.ts`, expose whitelisted `window.api.printReceipt` in `electron/preload.ts`, and add its type to `src/renderer/global.d.ts` (existing two channels untouched; contracts Â§New IPC channel)
- [x] T030 [US3] Wire end-to-end in renderer: `CheckoutModal` success â†’ `ReceiptPreviewModal` with real payload; preview fetches `settings.getProfile` (session-cached) for the identity block; Print Both dispatches copies array `[cashier, customer]` (FR-025)
- [x] T031 [P] [US3] Write passing-verifying E2E `tests/e2e/pos-receipt.e2e.spec.ts`: both banner labels present, `Rs.` strings, `printReceipt` stub invoked with cashier-first ordering, Close/Skip resets cart (physical paper output deferred to manual QA T057 per quickstart)

**Checkpoint**: All three P1 stories complete â€” the core commercial loop (sell â†’ pay â†’ receipt) works end-to-end in PKR.

---

## Phase 6: User Story 4 â€” Professional application shell (Priority: P2)

**Goal**: Sidebar + top bar shell with role-aware navigation, active state, identity/status, sign-out.

**Independent Test**: Sign in as each of the five roles â†’ sidebar shows exactly permitted modules with active highlight; top bar shows identity/user/health; sign-out returns to login; pinned E2E selectors still hold.

### Tests for User Story 4 âš ï¸

- [x] T032 [P] [US4] Extend `tests/e2e/shell-launch.e2e.spec.ts` additively: role-visibility matrix for ADMIN/MANAGER/CASHIER/KITCHEN/INVENTORY and sign-out round-trip â€” existing assertions (`.login-card h1`, `.shell-nav`, `[data-testid="health-ok"]`) preserved verbatim (FR-037)

### Implementation for User Story 4

- [x] T033 [US4] Redesign shell in `src/renderer/App.tsx`: sidebar from a typed `NavigationModule` registry (Dashboard/POS/Kitchen/Menu/Inventory/Cash Drawer/Reports/Users/System with role arrays mirroring server guards per data-model), emphasized active item, keyboard-operable focus order; remove the unconditional System button (now role-filtered like the rest) (FR-005/007)
- [x] T034 [US4] Build top bar in `App.tsx`: restaurant identity via `settings.getProfile` (cached), current username + role badge, health status dot polling existing `window.api.checkHealth()`, Sign out performing the existing `auth.logout` flow; mount `ToastProvider` globally; reserve Dashboard content slot for US5 (FR-006)
- [x] T035 [US4] Restyle `src/renderer/components/Login.tsx` with ui primitives while preserving `.login-card h1`, input autocomplete attributes, and Enter-to-submit behavior (pinned selector contract)

**Checkpoint**: Every screen now lives inside the professional shell; roles verified visually per SC-009.

---

## Phase 7: User Story 5 â€” Real-data dashboard (Priority: P2)

**Goal**: Manager dashboard with today's sales/orders/AOV, drawer status, pending kitchen, low stock, recent transactions, quick actions â€” all real, all `Rs.`.

**Independent Test**: Seed known orders/payments â†’ cards match figures exactly; drawer card reflects open/closed + expected cash; counts match kitchen/low-stock reality; nothing fabricated when sources are empty.

### Tests for User Story 5 âš ï¸

- [x] T036 [P] [US5] Write failing integration tests `tests/integration/recent-orders.test.ts`: seeded orders returned newest-first, limit clamp 1..50 default 10, stored `totalCents` verbatim (no recomputation)

### Implementation for User Story 5

- [x] T037 [US5] Implement read-only `recentOrders(limit)` query in `server/services/report.service.ts` per contract (orderBy createdAt desc; stored fields only) â€” the plan's documented complexity deviation
- [x] T038 [US5] Register `report.recentOrders` (ADMIN/MANAGER) in `server/rpc/index.ts` per contract
- [x] T039 [US5] Build `src/renderer/components/DashboardView.tsx`: summary cards (today `salesSummary` â†’ sales/orders/AOV display-only division; `drawer.current` status+expected cash; `kitchen.board` pending count; `inventory.lowStock` alerts) + Recent Transactions table (`report.recentOrders`, `Rs.` formatted) + quick actions navigating to POS/Kitchen/Drawer/Reports; omit-without-faking behavior per FR-012; per-card loading/empty/error states (FR-034)
- [x] T040 [US5] Register Dashboard in the shell registry for ADMIN/MANAGER and make it their landing tab (CASHIER default stays POS) in `src/renderer/App.tsx`

**Checkpoint**: Managers get an at-a-glance operational overview grounded entirely in authoritative data.

---

## Phase 8: User Story 6 â€” Fast kitchen board (Priority: P2)

**Goal**: Glanceable tickets: order #, elapsed time, items/qty, New/Preparing/Ready/Completed badges, instructions, one-click advance, calm 5s refresh.

**Independent Test**: Confirm an order with notes â†’ ticket appears New with elapsed timer; advances one legal step per click; invalid skips rejected with existing messages; board updates ~5s without scroll jumps.

### Tests for User Story 6 âš ï¸

- [x] T041 [P] [US6] Write failing E2E kitchen flow in `tests/e2e/kitchen-board.e2e.spec.ts` (using `helpers/app.ts`): ticket appears with mapped status label + notes; advance walks QUEUEDâ†’PREPARINGâ†’READYâ†’SERVED; invalid transition keeps existing error text

### Implementation for User Story 6

- [x] T042 [US6] Redesign `src/renderer/components/KitchenView.tsx`: large ticket cards with order number, ticking elapsed time, quantity-listed items, status badges mapped per data-model (`QUEUEDâ†’New`, `PREPARINGâ†’Preparing`, `READYâ†’Ready`, `SERVED/COMPLETEDâ†’Completed`), notes/instructions block, single primary advance action (FR-026)
- [x] T043 [US6] Make the 5-second poll flicker-free in `KitchenView.tsx`: reconcile tickets by order id (no unmount/remount, preserve scroll position); surface existing `kitchen.advance` rejection messages via `ErrorState` untouched (FR-027)

**Checkpoint**: Kitchen loop is faster to read than to describe; server transition matrix untouched.

---

## Phase 9: User Story 7 â€” Management screens in the redesigned UI (Priority: P3)

**Goal**: Menu, Inventory, Drawer, Reports, Users, System restyled with identical behavior â€” plus the Restaurant Profile editor.

**Independent Test**: Exercise each screen's existing operations end-to-end; outcomes (accepted inputs, computed values, messages) match pre-redesign behavior exactly, now presented via the design system in `Rs.`.

### Implementation for User Story 7 (six independent screens â€” fully parallelizable)

- [x] T044 [P] [US7] Redesign `src/renderer/components/MenuAdmin.tsx`: search, categories section, items table with `formatPkr` prices + availability/status badges, create/edit forms, deactivate/delete via `ConfirmDialog` preserving soft-vs-hard-delete semantics (FR-028)
- [x] T045 [P] [US7] Redesign `src/renderer/components/InventoryView.tsx`: search/filters, OK/LOW/OUT badges, adjust-with-reason workflow, movements ledger, monetary-free quantities displayed per existing units (FR-029)
- [x] T046 [P] [US7] Redesign `src/renderer/components/DrawerView.tsx`: open-session card, opening float/expected cash in `Rs.`, manager counted-close with signed variance (`Rs. -25`), session history table; existing `drawer.*` payloads unchanged (FR-030)
- [x] T047 [P] [US7] Redesign `src/renderer/components/ReportsView.tsx`: date-range filters, summary cards, top-items/category/payment-mix/refunds tables â€” numbers byte-equal to current outputs, per-section independent loading/error so one failed call no longer starves the rest (FR-031)
- [x] T048 [P] [US7] Redesign `src/renderer/components/UsersAdmin.tsx`: create-user form with role select, activate/deactivate confirmations, ADMIN-only audit ledger (FR-032)
- [x] T049 [US7] Upgrade `src/renderer/components/StatusArea.tsx` into the System screen: retain health checking/operational/failure tri-state + Retry with `[data-testid="health-ok"]`/`health-failure` intact, add Restaurant Profile editor form calling `settings.updateRestaurantProfile` with field-level validation errors (FR-032/FR-025)

**Checkpoint**: Every module consistent; behavior parity confirmed against existing integration tests.

---

## Phase 10: Polish & Cross-Cutting Concerns

**Purpose**: Migration completion, guarantees, and release readiness.

- [x] T050 Remove legacy `src/renderer/styles.css` once all views consume the token system; reconcile leftover duplicate class definitions
- [x] T051 [P] Create currency-scan tool `tools/currency-scan.mjs` (flags `$`, `USD`, `EUR`, `GBP` in renderer user-facing strings/placeholders) and run it clean â€” satisfies SC-001 automated evidence; document usage in quickstart
- [x] T052 Accessibility pass: verify token contrast â‰¥4.5:1 body text, visible focus on every interactive element, tooltips/aria-labels on icon-only controls, dialog semantics (FR-033)
- [x] T053 Performance pass: memoize POS grid/dashboard lists, dedupe polls, confirm transitions â‰¤200ms + reduced-motion honored, no perceptible navigation regression vs baseline (FR-036, SC-008)
- [x] T054 Layout QA at 1366Ã—768, 1440Ã—900, 1920Ã—1080: no horizontal scroll or obscured controls in any primary flow (SC-006)
- [x] T055 [P] Update documentation: README UI overview, `docs/troubleshooting.md` printing section (dialog vs silent, offline-printer recovery)
- [x] T056 Run full quality gates `npm test && npm run lint && npm run build`; fix regressions WITHOUT weakening existing business assertions (SC-007)
- [x] T057 Execute manual QA per `specs/003-pos-ui-redesign/quickstart.md` scenarios 1â€“7 (including physical Print Both Copies paper check) and record results in `specs/003-pos-ui-redesign/acceptance-report.md`

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: none â€” start immediately
- **Foundational (Phase 2)**: depends on T001 baseline; **BLOCKS all stories**
- **US1â†’US2â†’US3 (Phases 3â€“5)**: sequential â€” all three modify `PosView.tsx` flow (cart â†’ checkout hand-off â†’ receipt hand-off); each is independently demonstrable at its own checkpoint
- **US4 (Phase 6)**: after Phase 5 (shell wraps the finished P1 screens); independent of US5â€“US7 code
- **US5 (Phase 7)**: needs shell slot (T034); backend tasks T036â€“T038 may start anytime after Phase 2
- **US6 (Phase 8)**: after Phase 2 only â€” independent of US1â€“US5
- **US7 (Phase 9)**: after Phase 2 only; T049 additionally needs T024 (settings RPC)
- **Polish (Phase 10)**: after all stories; T050 last CSS task; T057 absolute last

### Cross-Story File Conflicts (why some sequencing is mandatory)

| File                                  | Touched by                    | Resolution                                       |
| ------------------------------------- | ----------------------------- | ------------------------------------------------ |
| `src/renderer/components/PosView.tsx` | US1 (T012â€“T015), US2 (T019) | strictly sequential                              |
| `src/renderer/App.tsx`                | US4 (T033â€“T034), US5 (T040) | US4 first                                        |
| `server/rpc/index.ts`                 | T024, T038                    | different registry blocks; sequential to be safe |
| `tests/e2e/pos-order.e2e.spec.ts`     | T011, T017                    | same file, sequential                            |

Everything else marked [P] is conflict-free.

### Parallel Opportunities

- Within Phase 2: T003/T004/T005/T007/T008/T009 simultaneously
- US3 backend track (T021â€“T024) runs parallel to frontend receipt track (T025â€“T027)
- US7's six screens (T044â€“T049*) fully parallel â€” distinct files (*T049 waits on T024)
- US6 entire phase can proceed while US4/US5 are in flight (different files)

---

## Parallel Example: User Story 3

```bash
# Backend contract track (parallel):
Task: "Unit tests tests/unit/receipt-mapping.test.ts"          # T021
Task: "Integration tests tests/integration/settings.test.ts"   # T022
# then sequentially: T023 â†’ T024

# Frontend receipt track (parallel with backend track):
Task: "lib/receipt.ts builder"                                  # T025
Task: "ReceiptDocument.tsx + styles/receipt.css"                # T026
# then: T027 preview modal â†’ T030 wiring

# Main-process track (after T026 defines the document shape):
Task: "electron/print.ts"                                       # T028
Task: "IPC + preload + typings"                                 # T029
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. T001â€“T002 (setup) â†’ T003â€“T010 (foundation)
2. Complete Phase 3 (US1) â†’ **STOP and VALIDATE** at T016 checkpoint
3. A modern PKR POS inside the legacy chrome is already a demoable increment

### Incremental Delivery

1. Foundation â†’ US1 (MVP) â†’ US2 â†’ US3 â‡’ **complete commercial loop** (sell â†’ pay â†’ dual-copy receipt)
2. US4 shell â†’ US5 dashboard â†’ US6 kitchen â‡’ operational completeness
3. US7 management screens â‡’ back-office consistency
4. Phase 10 polish â‡’ release candidate

### Suggested MVP Scope

**User Story 1 alone** (with Phases 1â€“2): independently valuable, independently testable, zero backend risk.

---

## Notes

- Tests are mandated by the spec (not optional here); each story's test tasks precede implementation and must fail first
- All existing test business assertions are frozen (FR-037); E2E selector changes only in lockstep with markup
- Money crosses module boundaries only as integer cents; `formatPkr` is the sole presentation exit point
- Commit after each task or logical group; stop at any checkpoint to validate the story independently
