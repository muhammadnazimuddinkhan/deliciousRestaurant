# Implementation Plan: Professional UI/UX Redesign with PKR Currency and Dual-Copy Receipts

**Branch**: `003-pos-ui-redesign` | **Date**: 2026-08-24 | **Spec**: [spec.md](./spec.md)
**Input**: Feature specification from `/specs/003-pos-ui-redesign/spec.md`

## Summary

Redesign the presentation layer of the working Delicious Restaurant Electron POS into a professional commercial interface: token-based design system, sidebar/top-bar shell with role-aware navigation, real-data Dashboard, cashier-optimized POS, checkout modal, and a new dual-copy receipt experience (CASHIER COPY / CUSTOMER COPY preview plus sequential printing via Electron's built-in print pipeline). Every monetary display renders through one centralized PKR formatter (`Rs. 1,250.50`). Backend services, financial calculations, database schema, auth/authz, and existing tests remain unchanged; all backend work is strictly additive (settings reads/writes, one read-only reports query, one print IPC channel).

## Technical Context

**Language/Version**: TypeScript 5.6 strict mode; Node.js 20 LTS; Electron 31.7
**Primary Dependencies**: React 18.3, Vite 5.4, Prisma 5.20, Express 4.21 (health route only), Vitest 2.1, Playwright 1.47 — **no new dependencies added**
**Storage**: SQLite (`app.db`) via Prisma — schema unchanged; restaurant profile reuses existing `ApplicationSetting` key/value table
**Testing**: Vitest (unit/integration) + Playwright Electron driver (E2E); new tests are additive
**Target Platform**: Windows 10/11 desktop POS; optimized for 1366×768, 1440×900, 1920×1080 (min window 800×600 preserved)
**Project Type**: Desktop app (Electron main process + React renderer over whitelisted IPC bridge)
**Performance Goals**: Cold start to login ≤ 3 s; perceived tab switch ≤ 300 ms; receipt preview ≤ 2 s after payment; Print Both Copies completes ≤ 15 s on working printer (SC-003/004/008)
**Constraints**: All visible currency is `Rs.`/PKR (zero `$`/USD/EUR/GBP); integer-cents money and half-up rounding untouched; additive-only IPC/RPC changes; existing Playwright selectors updated only in lockstep with markup; transitions ≤ 200 ms honoring reduced-motion
**Scale/Scope**: 9 existing screens restyled, 3 new surfaces (Dashboard, Checkout modal, Receipt preview), 5 roles, ~33 existing RPC operations preserved verbatim + 3 additive operations + 1 additive IPC channel

## Constitution Check

_GATE: Must pass before Phase 0 research. Re-check after Phase 1 design._

`.specify/memory/constitution.md` currently contains template placeholders — no ratified principles or numeric gates exist to enforce. Gates are therefore evaluated against the repository's established conventions (from features 001–002) and the spec's binding constraints:

| Gate (repo convention)                                       | Status                                                                                                                                                    |
| ------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Spec bounded, phased, acceptance criteria defined            | PASS (spec §Phases, §Final Acceptance Criteria)                                                                                                           |
| No fake/mock data; real APIs only                            | PASS (FR-011/012 forbid fabricated metrics)                                                                                                               |
| Financial math unchanged; transactions untouched             | PASS (FR-004, FR-039; formatter is display-only)                                                                                                          |
| Role guards on sensitive/new operations                      | PASS (settings update ADMIN/MANAGER; recentOrders MGR_ADMIN; print channel validates payload shape, no role bypass since it renders already-fetched data) |
| Tests mandatory, not deleted to pass                         | PASS (FR-037/038, SC-007)                                                                                                                                 |
| Security posture: contextIsolation, whitelisted preload only | PASS (new print method follows existing 2-channel whitelist pattern)                                                                                      |
| Partial-failure safety for persistent actions                | PASS (print failures non-blocking; sale already committed)                                                                                                |

Post-design re-check (after Phase 1): still PASS — see Complexity Tracking for the single justified deviation (one additive read-only RPC).

## Project Structure

### Documentation (this feature)

```text
specs/003-pos-ui-redesign/
├── plan.md              # This file
├── research.md          # Phase 0 output — decisions D1–D9
├── data-model.md        # Phase 1 output — presentation entities + settings keys
├── contracts/           # Phase 1 output — additive RPC/IPC contracts
│   └── rpc-and-ipc-contracts.md
├── quickstart.md        # Phase 1 output — run/test/manual-QA guide
└── tasks.md             # Phase 2 output (/sp.tasks — NOT created here)
```

### Source Code (repository root)

```text
src/renderer/
├── main.tsx                        # imports style layers
├── App.tsx                         # redesigned shell (sidebar, top bar)
├── global.d.ts                     # + window.api.printReceipt typing
├── styles/
│   ├── tokens.css                  # design tokens (color/type/space/radius/shadow)
│   ├── base.css                    # reset, typography, focus/disabled/error states
│   ├── components.css              # shared primitive classes
│   └── receipt.css                 # 80mm receipt layout + @media print
├── lib/
│   ├── currency.ts                 # THE centralized PKR formatter
│   └── receipt.ts                  # payment result -> ReceiptCopy view models
├── components/
│   ├── ui/                         # Button, Input, Select, Card, Table, Badge,
│   │                               # Modal, Toast, Tabs, SearchField, Spinner,
│   │                               # EmptyState, ErrorState, ConfirmDialog
│   ├── Login.tsx                   # restyled (behavior unchanged)
│   ├── PosView.tsx                 # redesigned POS
│   ├── CheckoutModal.tsx           # NEW checkout experience
│   ├── ReceiptPreviewModal.tsx     # NEW dual-copy preview + print actions
│   ├── DashboardView.tsx           # NEW real-data dashboard
│   ├── KitchenView.tsx             # ticket board redesign
│   ├── MenuAdmin.tsx               # redesign
│   ├── InventoryView.tsx           # redesign
│   ├── DrawerView.tsx              # redesign
│   ├── ReportsView.tsx             # redesign
│   ├── UsersAdmin.tsx              # redesign
│   └── StatusArea.tsx              # System screen (health + restaurant profile)
electron/
├── main.ts                         # registers "receipt:print" handler
├── print.ts                        # NEW hidden-window sequential print helper
└── preload.ts                      # + whitelisted printReceipt()
server/
├── services/settings.service.ts    # NEW restaurant profile get/update (ApplicationSetting keys)
├── services/report.service.ts      # + recentOrders() read-only query
└── rpc/index.ts                    # + settings.getProfile, settings.updateRestaurantProfile,
                                    #   report.recentOrders (additive registry entries only)
tests/
├── unit/currency.test.ts           # NEW PKR formatter cases
├── unit/receipt-mapping.test.ts    # NEW payment result -> copy view models
├── integration/settings.test.ts    # NEW profile persistence/validation
├── integration/recent-orders.test.ts # NEW read-only aggregate correctness
└── e2e/
    ├── helpers/app.ts              # extracted launch+admin-bootstrap fixture (refactor of inline boilerplate)
    ├── shell-launch.e2e.spec.ts    # selectors preserved or renamed lockstep
    └── pos-receipt.e2e.spec.ts     # NEW POS->pay->preview->copies flow
```

**Structure Decision**: Existing flat `components/` layout is preserved (minimal churn); shared primitives live in `components/ui/`, cross-cutting logic in `lib/`, styling in layered `styles/*.css` replacing the single `styles.css`. Main-process printing logic is isolated in `electron/print.ts` so the audited `main.ts` bootstrap changes minimally.

## Complexity Tracking

> Single justified deviation from "additive-only, nothing new" posture:

| Violation                                                | Why Needed                                                                                                                                                                               | Simpler Alternative Rejected Because                                                                                                                                                                    |
| -------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Additive read-only RPC `report.recentOrders` (MGR_ADMIN) | Spec FR-011 mandates a Recent Transactions dashboard card built from real data; no order-listing operation exists today (only `order.get(id)`), so there is no existing source to render | Omitting the card satisfies FR-012 but silently drops FR-011 content; adding it as a read-only query reuses existing service patterns, touches no business calculation, and is documented in contracts/ |

No other deviations: no new dependencies, no schema change, no modified RPC payloads, no removed features.
