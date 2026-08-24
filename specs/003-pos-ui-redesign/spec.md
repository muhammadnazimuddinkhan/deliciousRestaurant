# Feature Specification: Professional UI/UX Redesign with PKR Currency and Dual-Copy Receipts

**Feature Branch**: `003-pos-ui-redesign`
**Created**: 2026-08-24
**Status**: Draft
**Input**: User description: "Redesign the existing Delicious Restaurant Electron POS UI/UX into a professional, cashier-friendly commercial interface. Preserve all existing business functionality, APIs, database schema, authentication/authorization, tests, and financial calculations. ALL monetary values MUST display in Pakistani Rupees (PKR / Rs.) via one centralized currency formatter — no $, USD, EUR, or GBP anywhere in the UI. Receipts must support a clearly-labeled CASHIER COPY and CUSTOMER COPY with preview and 'Print Both Copies' workflow. Specification only; phased implementation to follow."

---

## Purpose & Core Principle

This feature redesigns the **presentation layer** of the existing, fully functional Delicious Restaurant POS. The application already works: orders, payments, cash drawer, kitchen workflow, inventory, reports, users, audit, backups, and health are implemented, tested, and running.

**Non-negotiable constraints:**

1. Existing business functionality must remain operational after the redesign.
2. The database schema must not change (the existing key/value settings table is sufficient for any new display-oriented configuration).
3. Real backend data must be used everywhere; no mock data may be introduced.
4. No working feature may be removed.
5. Underlying financial/business calculations (integer minor-unit money, half-up tax rounding, discount clamping, change computation) must not be modified.
6. All visible currency is **Pakistani Rupees (PKR)**, formatted `Rs. 1,500` / `Rs. 1,250.50`, produced by exactly one centralized formatter used by every screen.
7. This document is a specification; broad implementation begins only in later phases.

---

## Current-State Audit (Implementation Safety)

Documented from direct inspection of the codebase on branch `003-pos-ui-redesign`.

### A1. Existing frontend architecture

- Stack: Electron 31 + React 18 + Vite 5 renderer, TypeScript strict mode (`src/renderer` scope). No router library, no state-management library, no CSS framework — one global stylesheet (`src/renderer/styles.css`, 261 lines, warm cream/red/green palette, Segoe UI).
- Entry: `src/renderer/main.tsx` → `App.tsx`. Navigation is manual tab state (`useState("pos")`) with a static role-filtered tab list; content swaps via conditional rendering.
- Data access: every call goes through `src/renderer/rpc.ts` → `window.api.invoke(name, payload, token)` → generic IPC `"rpc"` channel → server RPC registry. Health uses dedicated `window.api.checkHealth()` → IPC `"health:check"`.
- State: local `useState` per screen; auth token held in a module variable (not persisted); current user lives in `App` state and is passed down as props.
- Keyboard support: only Enter-to-submit on login. No shortcuts, no focus management beyond native browser defaults.

### A2. Existing UI pages (all in `src/renderer/components/`)

| Screen            | File                | Notes                                                                                              |
| ----------------- | ------------------- | -------------------------------------------------------------------------------------------------- |
| Login             | `Login.tsx`         | First-run admin creation gate + login                                                              |
| POS (default tab) | `PosView.tsx`       | Category chips, item tiles, cart table, totals, discount/tax inputs, cash/card pay buttons         |
| Kitchen           | `KitchenView.tsx`   | Ticket cards, status advance button, 5 s polling                                                   |
| Menu admin        | `MenuAdmin.tsx`     | Category create, item create, availability toggle, deactivate/remove                               |
| Inventory         | `InventoryView.tsx` | Item create, stock table with LOW badges, adjust form, movements ledger                            |
| Cash drawer       | `DrawerView.tsx`    | Open session, opening float, expected cash, manager close w/ counted cash + variance               |
| Reports           | `ReportsView.tsx`   | Date range, sales summary, top items, category mix, payment mix, refunds/cancellations             |
| Users             | `UsersAdmin.tsx`    | Create user (5 roles), activate/deactivate, recent audit events                                    |
| System            | `StatusArea.tsx`    | Health check with checking/ok/failure tri-state and retry (only screen with full loading/error UX) |

**There is no Dashboard screen** — the app boots straight into POS. "System" is only the health check; restaurant/system settings do not exist as a screen.

### A3. Existing reusable components

None. There are no shared Button/Input/Modal/Table/Badge/Toast primitives. Each screen hand-rolls its own error banners (`div.role="alert".form-error` in 7 files), success notices (3 files), and a duplicated try/catch-reload helper (4 variants). A `money()` formatter `(c/100).toFixed(2)` prefixed with `$` is copy-pasted into 4 files (`PosView.tsx:32`, `MenuAdmin.tsx:17`, `DrawerView.tsx:4`, `ReportsView.tsx:4`).

### A4. Existing receipt architecture

- The server already produces a complete receipt **data payload**: `buildReceipt(order)` in `server/services/payment.service.ts` returns order id, timestamps, item lines (name snapshot, quantity, unit price, line total), subtotal/discount/tax-rate/tax/total, and per-payment records (method, amount, tendered, change, status).
- This payload is returned inside the `payment.pay` result and again after refund.
- **The renderer discards it today**: `PosView.tsx` types the response as `{ changeCents }` only and shows a transient text notice. No receipt is rendered, previewed, or printed anywhere.

### A5. Existing printing mechanism

**There is none.** Repo-wide search finds zero use of any print API, printer selection, PDF export, or ESC/POS byte generation in `electron/`, `server/`, or `src/`. Receipt printing must therefore be introduced as an additive enhancement, not a modification of existing behavior.

### A6. Existing Electron IPC involved in printing

Only two IPC channels exist: `"rpc"` (generic dispatch envelope `{name, payload, token}` → `{ok, result}` / `{ok:false, status, userMessage}`) and `"health:check"`. Preload exposes exactly two whitelisted methods under `window.api` with context isolation enabled and node integration disabled. Any printing support must follow this same security pattern via new whitelisted preload methods backed by the platform's built-in printing capability (render receipt HTML off-screen and invoke the standard system print pipeline), including sequential multi-copy output. No third-party printer dependencies are introduced.

### A7. Existing APIs

HTTP exposes only `GET /health` (localhost-only Express). All business operations are RPC operations dispatched over IPC (~33 channel names / 38 call sites): `auth.*` (status/setupFirstAdmin/login/logout), `menu.*` (list/category.create/update/item.create/update/availability/deactivate), `order.*` (create/get/addItem/removeItem/setDiscountTax/confirm/cancel), `kitchen.board|advance`, `payment.pay|refund`, `drawer.open|current|close|history`, `report.salesSummary|topItems|categorySales|paymentMix|refundsCancellations`, `user.create|list|setActive`, `audit.list`, `system.backup|backups`. Money crosses these boundaries exclusively as integer minor units (`*Cents`); tax as basis points. Payment methods are CASH and CARD (record-only), supporting split tenders, partial payments, cash change, and manager-approved refunds that reverse stock.

### A8. Existing authentication/authorization

Five roles: ADMIN, MANAGER, CASHIER, KITCHEN, INVENTORY. scrypt password hashing, in-memory sessions with 12-hour TTL, first-run admin bootstrap gated on zero users. Authorization is enforced server-side twice: declarative role arrays on each RPC operation plus inline manager checks for discounts, refunds, and drawer close. Client-side role filtering of tabs is cosmetic convenience only.

### A9. Existing tests

- Vitest unit (4 files): auth primitives, config loader, logger redaction, single-instance lock.
- Vitest integration (9+ files, throwaway SQLite): menu rules, order lifecycle/totals/kitchen transitions, payments (split/change/refunds), cash drawer math, inventory ledger, reports aggregates, backup, health ok/failure, DB first-run/reuse/recovery. These pin the financial behavior that must not regress.
- Playwright E2E (2 specs): shell launch with first-run admin creation asserting `.login-card h1`, `.shell-nav`, `[data-testid="health-ok"]`; quality gate asserting scripts and typecheck. These selectors are the pinned UI contract; the redesign either preserves them or updates both markup and test together deliberately.
- Gaps (no coverage anywhere): receipt rendering/printing, currency formatting, dashboard, component-level UI.

### A10. Files expected to change

| Area                                                                    | Change                                                                                                                                                             |
| ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `src/renderer/styles.css`                                               | Replaced by the design-system stylesheet(s) (tokens + components)                                                                                                  |
| `src/renderer/App.tsx`                                                  | Redesigned shell (sidebar, top bar, active nav, role-aware System entry)                                                                                           |
| All 9 view components                                                   | Visual/layout redesign; behavior preserved                                                                                                                         |
| New shared modules                                                      | Centralized currency formatter; shared UI primitives; Dashboard view; checkout modal; receipt preview components; design tokens                                    |
| `src/renderer/global.d.ts` + `electron/preload.ts` + `electron/main.ts` | Additive whitelisted receipt-preview/print channels (no changes to existing two channels' contracts)                                                               |
| `server/rpc/index.ts` (+ small settings read/write service functions)   | Additive restaurant-profile settings RPCs reusing the existing key/value settings store (no schema change)                                                         |
| `tests/**`                                                              | Additive tests only (currency, receipt copies, print workflow, dashboard); existing assertions preserved; E2E selectors updated in lockstep if markup renames them |
| `package.json`                                                          | No new runtime dependencies expected                                                                                                                               |

Not changed: Prisma schema, existing service calculations, existing RPC payloads consumed today, auth/session logic.

---

## User Scenarios & Testing _(mandatory)_

### User Story 1 - Cashier sells on a professional PKR point-of-sale screen (Priority: P1)

A cashier signs in and lands on a modern POS screen. Menu categories appear as clearly styled chips; menu items appear as large touch/mouse-friendly cards showing the item name and price in Pakistani Rupees (e.g., `Rs. 450`). A search box filters items instantly. Tapping a card adds it to a persistent order panel showing quantity steppers, remove actions, and running Subtotal / Discount / Tax / Grand Total — every figure prefixed `Rs.`. Unavailable items are visibly disabled. The cashier can discard the order (with confirmation) or proceed to payment.

**Why this priority**: The POS is the highest-value, highest-frequency screen; its usability directly determines staff speed and the app's commercial credibility.

**Independent Test**: Sign in as CASHIER, add items from at least two categories, edit quantities, and verify every displayed amount uses `Rs.` formatting and matches the underlying totals shown previously (values unchanged from current behavior). Fully demonstrable without any other story.

**Acceptance Scenarios**:

1. **Given** an authenticated cashier on the POS screen, **When** they view any menu item, **Then** the price renders as `Rs. <amount>` with thousands separators (e.g., `Rs. 1,250.50`) and no `$` symbol appears anywhere on screen.
2. **Given** items in the current order, **When** the cashier increases/decreases quantity or removes a line, **Then** subtotal, discount, tax, and grand total update immediately, each displayed in `Rs.`, and values equal the amounts produced by the unchanged backend calculation.
3. **Given** a search term typed into the POS search box, **Then** matching items filter within one interaction without a page reload.
4. **Given** a marked-unavailable item, **When** rendered, **Then** it is visually distinguished and cannot be added to the order.
5. **Given** a non-empty order, **When** the cashier activates "Clear order", **Then** a confirmation is required before lines are discarded.

---

### User Story 2 - Cashier takes payment through a clear checkout with correct change (Priority: P1)

After confirming the order, the cashier opens a professional checkout view showing the order number, line items, and Subtotal / Discount / Tax / Grand Total in `Rs.`. They choose Cash or Card (the two supported methods). For cash, they enter the amount tendered (labeled in rupees) and see change due computed live (e.g., Tendered `Rs. 1,500` → Change `Rs. 70`). Confirming records the payment exactly as the existing system does — same totals, same rounding, same split/partial-payment support — and leads into the receipt experience.

**Why this priority**: Payment correctness and clarity are the core trust moment between restaurant and customer.

**Independent Test**: Complete a cash sale where tendered exceeds total and verify change equals tendered minus grand total using rupee formatting; complete a card sale with no change row; both preserve historical numeric results.

**Acceptance Scenarios**:

1. **Given** a confirmed order of grand total `Rs. 1,430`, **When** the cashier enters tendered `Rs. 1,500` (cash), **Then** change displays `Rs. 70` before confirmation.
2. **Given** a confirmed order, **When** paying by card, **Then** no tendered/change entry is required and payment completes as today.
3. **Given** a partially paid order, **When** a second payment completes it, **Then** the outstanding amount shown before payment equals grand total minus prior payments, in `Rs.`, and final change reflects cumulative cash tendered (existing behavior).
4. **Given** tendered less than the amount due for a single cash payment, **When** confirming, **Then** the existing rejection message appears and no partial state is left behind.

---

### User Story 3 - Staff previews and prints dual-copy receipts (Priority: P1)

Immediately after successful payment, a receipt preview modal appears rendering the real receipt generated from the payment response. It offers: **Print Cashier Copy**, **Print Customer Copy**, **Print Both Copies**, and **Close/Skip**. Each copy carries a prominent banner — **CASHIER COPY** or **CUSTOMER COPY** — and contains: restaurant name (and address/phone/footer when configured), order/receipt number, date, time, cashier name, itemized lines (quantity × unit price = line total), Subtotal, Discount, Tax, TOTAL, payment method, amount tendered, change, and footer — every monetary value in `Rs.`. "Print Both Copies" prints the Cashier Copy first, then the Customer Copy, sequentially. Printing failures never block or roll back the completed sale.

Example receipt body:

```
        DELICIOUS RESTAURANT
         CASHIER COPY
Order #1024      24-Aug-2026 14:05
Cashier: m.raheem
----------------------------------
2 x Biryani        Rs. 350   Rs. 700
1 x Kebab Plate    Rs. 650   Rs. 650
----------------------------------
Subtotal                     Rs. 1,350
Discount                     Rs. -50
Tax (10%)                    Rs. 130
TOTAL                        Rs. 1,430
Payment: CASH
Tendered                     Rs. 1,500
Change                       Rs. 70
----------------------------------
    Thank you for dining with us!
```

**Why this priority**: Dual-copy receipts are an explicit business requirement and the largest genuinely new capability; everything else is restyling of working screens.

**Independent Test**: Pay for an order, verify the preview shows both labeled copies with all fields in `Rs.`, trigger each print action, and confirm two documents reach the printer in cashier-then-customer order when using Print Both; verify Close/Skip leaves the sale recorded.

**Acceptance Scenarios**:

1. **Given** a completed payment, **When** the receipt preview opens, **Then** it displays the Cashier Copy content with a visible "CASHIER COPY" label and all required fields in `Rs.`.
2. **Given** the preview open, **When** switching to the Customer Copy (or scrolling to its section), **Then** identical financial content appears under a "CUSTOMER COPY" label.
3. **Given** the preview open, **When** "Print Both Copies" is activated, **Then** the cashier copy job is submitted first and the customer copy second.
4. **Given** the printer is offline/unavailable, **When** any print action is taken, **Then** a clear error toast appears with retry guidance, the preview remains usable, and the recorded sale is unaffected.
5. **Given** the preview open, **When** "Close/Skip" is chosen, **Then** the modal closes, the POS resets to an empty order, and no duplicate charge occurs.
6. **Given** refund of a paid order (manager), **Then** any receipt representation shown reflects the refunded state consistent with existing refund data.

---

### User Story 4 - Staff navigates a professional application shell (Priority: P2)

The app presents a fixed left sidebar listing the modules available to the signed-in user's role — Dashboard, POS, Kitchen, Menu, Inventory, Cash Drawer, Reports, Users, System — with a highlighted active item, plus a top bar showing the restaurant identity ("Delicious Restaurant"), the signed-in user's name and role, a connection/system status indicator, and a Sign out action. Role visibility mirrors existing rules (e.g., KITCHEN sees Kitchen but not Reports; CASHIER sees POS and Drawer but not Users), and the previously unconditional "System" entry now follows role-appropriate visibility. Sign-out returns to the login screen exactly as today.

**Why this priority**: The shell frames every other screen; it delivers the "commercial product" impression and enforces navigational role clarity without touching authorization logic.

**Independent Test**: Sign in as each of the five roles and record which nav items appear; verify the active item highlights on navigation and sign-out returns to login.

**Acceptance Scenarios**:

1. **Given** each role (ADMIN, MANAGER, CASHIER, KITCHEN, INVENTORY), **When** signed in, **Then** the sidebar shows exactly the modules their role may operate (per existing server-side permissions) and hides the rest.
2. **Given** any screen, **When** the user clicks Sign out, **Then** the session ends as today and the login screen appears.
3. **Given** the top bar, **Then** restaurant identity, current username, role badge, and a health/status indicator are visible on every screen at 1366×768 and above.

---

### User Story 5 - Manager sees a real-data dashboard (Priority: P2)

A new Dashboard greets eligible roles with live figures drawn only from existing data sources: Today's sales total, Today's order count, Average order value, Cash drawer status (open/closed and expected cash when open), Pending kitchen orders count, Low-stock alerts count/list, Recent transactions, and quick-action shortcuts (New sale → POS, Open Kitchen, Open Cash Drawer, View Reports). Every monetary figure is `Rs.`-formatted. If a metric has no backing data source it is omitted rather than faked.

**Why this priority**: Gives owners/managers an at-a-glance operational overview and completes the "commercial POS" expectation; depends only on existing queries plus display-only derivations.

**Independent Test**: Create known orders/payments, open Dashboard, and verify each card matches those figures with `Rs.` formatting and zero fabricated values.

**Acceptance Scenarios**:

1. **Given** N paid orders totaling T today, **When** a manager opens Dashboard, **Then** Today's Sales shows `Rs. T`, Today's Orders shows N, and Average Order Value shows `Rs. (T/N)` rounded to 2 decimals.
2. **Given** an open drawer session with expected cash E, **Then** the drawer card shows open status and `Rs. E`; with no session it shows closed/not-opened state.
3. **Given** K non-completed kitchen tickets, **Then** pending-kitchen shows K; given L low-stock items, the alert lists them.
4. **Given** a cashier role lacking report permission, **When** viewing any dashboard element restricted by existing permissions, **Then** it respects current authorization behavior (omitted or denied as today).

---

### User Story 6 - Kitchen runs tickets on a fast board (Priority: P2)

Kitchen staff see large, glanceable ticket cards showing order number, elapsed time since confirmation, items with quantities, status badge (**New**, **Preparing**, **Ready**, **Completed** mapped from the existing QUEUED/PREPARING/READY/SERVED/COMPLETED states), and special instructions where present on the order. One primary action advances each ticket to its next legal status (existing transition matrix untouched). The board auto-refreshes on the existing cadence without flicker or scroll jumps.

**Why this priority**: Speed during service rush is critical; restyling must not slow the kitchen loop.

**Independent Test**: Create and confirm orders, observe them appear as tickets, advance each stage, and verify labels, elapsed time, and refresh behavior.

**Acceptance Scenarios**:

1. **Given** a newly confirmed order, **When** the board refreshes, **Then** a ticket appears labeled New with order number, items, quantities, and elapsed time.
2. **Given** a ticket, **When** advanced, **Then** it moves through New → Preparing → Ready → Completed per existing rules and invalid skips remain rejected with the existing messages.
3. **Given** an order carrying notes/special instructions, **Then** they render on the ticket.

---

### User Story 7 - Managers administer Menu, Inventory, Cash Drawer, Reports, Users, and System in the redesigned UI (Priority: P3)

All management screens adopt the shared design system while preserving every existing capability and rule: Menu (search, categories, items with `Rs.` prices, availability/status, add/edit/delete with confirmations, soft-delete semantics); Inventory (search/filter, quantity, OK/LOW/OUT badges, adjust-with-reason flow, movements ledger); Cash Drawer (opening float, expected cash, manager counted-cash close, variance, session history — all `Rs.`); Reports (date filters, summary cards, top items, category mix, payment-method breakdown, refunds — all `Rs.`, calculations untouched); Users (create with role select, activate/deactivate, audit trail for ADMIN); System (health status card with retry, plus a Restaurant Profile editor for name/address/phone/receipt footer persisted in the existing settings store so receipts can display configured identity).

**Why this priority**: Essential back-office surfaces, but lower transaction frequency than POS/Kitchen; they complete consistency.

**Independent Test**: Exercise each screen's existing operations end-to-end and confirm identical outcomes (same accepted/rejected inputs, same computed values) with the new visual presentation.

**Acceptance Scenarios**:

1. **Given** the Menu screen, **When** creating/editing/deactivating items and toggling availability, **Then** outcomes match existing behavior, prices show `Rs.`, and destructive removal asks for confirmation.
2. **Given** Inventory, **When** adjusting stock with a reason, **Then** ledger entries match today's semantics; LOW/OUT statuses render distinctly.
3. **Given** Cash Drawer, **When** a manager closes with counted cash differing from expected, **Then** variance displays in `Rs.` (e.g., `Rs. -25`) and is audited as today.
4. **Given** Reports for a date range, **Then** summary cards, tables, and payment-method breakdown match current numbers with `Rs.` formatting.
5. **Given** ADMIN on Users/System, **Then** user lifecycle and audit views behave identically, and saving a Restaurant Profile persists and later appears on receipts.

---

## Edge Cases

- What happens when the session expires (12-hour TTL) mid-order? Existing errors surface gracefully; the redesigned UI must present the same failure as a clear, non-destructive message with re-login path, preserving any unsent state where technically feasible.
- What happens when there are no categories/items yet? POS shows a guided empty state (not a blank grid); Dashboard omits rather than fabricates metrics.
- What happens with very long item names or many order lines? Cards/cart/receipt truncate or wrap legibly; receipt stays within printable width.
- What happens when discount entered exceeds subtotal? Existing clamp applies; display shows the clamped value in `Rs. -X`.
- What happens when tendered is less than amount due? Existing rejection message; no partial payment created.
- What happens when tax rate is unset (0 bps)? Tax row shows `Rs. 0` with the current percentage display convention.
- What happens when the printer is missing/offline/mid-job? Error surfaced per Story 3 scenario 4; sale remains recorded; retry and skip always available.
- What happens when two stations poll kitchen simultaneously? Polling continues to converge to server truth; no optimistic status that could diverge.
- What happens at minimum resolution 1366×768? All primary flows remain fully operable without horizontal scrolling; POS cart remains visible or reachable without losing context.
- What happens when a role-restricted user deep-links/manually switches tabs? Server-side authorization continues to reject; UI shows the existing permission error cleanly.
- What happens when restaurant profile is unconfigured? Receipts fall back to "Delicious Restaurant" and omit blank optional fields rather than printing placeholders.

## Requirements _(mandatory)_

### Functional Requirements

**Currency (PKR) — mandatory**

- **FR-001**: The application MUST provide exactly ONE centralized currency formatter that renders integer minor units as Pakistani Rupees in the form `Rs. 1,500`, `Rs. 25,000`, `Rs. 1,250.50` (thousands separators; decimals shown to 2 places when fractional).
- **FR-002**: Every monetary display MUST use that formatter — POS prices, cart lines, subtotal, discount, tax, grand total, tendered, change, drawer amounts, reports, dashboard, inventory monetary values, checkout, and both receipt copies. No `$`, USD, EUR, GBP, or other foreign currency symbol/code may remain visible anywhere in the UI.
- **FR-003**: Monetary input fields (price, discount, tendered, float, counted cash) MUST be labeled/hinted in rupees (e.g., "Cash tendered (Rs.)") and continue converting to the internal integer representation exactly as they do today.
- **FR-004**: The formatter and redesign MUST NOT alter any underlying calculation, rounding rule, stored precision, or API payload; existing cents-based values pass through unchanged.

**Application shell**

- **FR-005**: The shell MUST provide a left sidebar with the module set {Dashboard, POS, Kitchen, Menu, Inventory, Cash Drawer, Reports, Users, System}, an emphasized active-navigation state, and visibility filtered by the signed-in user's role consistent with existing server-side permissions (including role-correct treatment of System).
- **FR-006**: The shell MUST provide a top bar with restaurant identity, current user name and role, an application/health status indicator, and a Sign out action performing the existing logout flow.
- **FR-007**: Shell navigation MUST be keyboard-operable with visible focus indicators.

**Design system**

- **FR-008**: A documented token set MUST define color palette, typography scale, spacing, border radius, shadows, iconography, and interaction/focus/disabled/error states, applied consistently across all screens.
- **FR-009**: Shared reusable primitives MUST exist for Button, Input, Select, Card, Table, Badge, Modal/Dialog, Toast, Tabs, Search field, Loading, Empty, and Error states, Confirmation dialog, and Receipt preview, replacing the currently duplicated per-screen implementations.
- **FR-010**: Default browser-looking controls MUST be replaced by styled equivalents; excessive gradients/animations are prohibited (transitions ≤ 200 ms, honoring reduced-motion preference).

**Dashboard**

- **FR-011**: The Dashboard MUST render only real data from existing sources: today's sales, today's orders, average order value (display-only derivation), drawer status/expected cash, pending kitchen count, low-stock alerts, and recent transactions, plus quick actions navigating to POS/Kitchen/Drawer/Reports.
- **FR-012**: The Dashboard MUST omit any metric lacking a backing data source rather than displaying placeholder or fake values.

**POS**

- **FR-013**: The POS MUST offer instant client-side search over item names, category chip filtering, and menu cards showing name, `Rs.` price, and availability state.
- **FR-014**: The order panel MUST support per-line quantity increment/decrement, remove, and live `Rs.` totals (subtotal/discount/tax/grand total) reflecting the unchanged backend computations.
- **FR-015**: Discount entry MUST remain restricted to MANAGER/ADMIN with mandatory reason (existing rules), and tax display MUST reflect the order's basis-point rate.
- **FR-016**: Clear/discard order MUST require confirmation; pay actions MUST remain disabled until a payable order exists.
- **FR-017**: The POS MUST be operable efficiently by mouse and keyboard (logical tab order; Enter/Escape behavior in dialogs; practical shortcuts where they don't conflict with typing).

**Checkout**

- **FR-018**: Checkout MUST present order number, itemized lines, and `Rs.` totals; support the existing CASH and CARD methods; compute change live from tendered for cash; and preserve split/partial-payment behavior end-to-end.
- **FR-019**: Successful checkout MUST hand the real receipt payload returned by payment to the receipt preview (Story 3) instead of discarding it.

**Receipts & printing**

- **FR-020**: A receipt preview MUST open automatically after successful payment, rendering the actual payment-response data with both copy sections available and `Rs.` currency throughout.
- **FR-021**: The **CASHIER COPY** MUST be prominently labeled "CASHIER COPY" and include restaurant name/details-if-configured, order number, date, time, cashier, items with quantity/unit price/line total, subtotal, discount, tax, grand total, payment method(s), tendered, change, and footer.
- **FR-022**: The **CUSTOMER COPY** MUST be prominently labeled "CUSTOMER COPY" with the equivalent customer-facing content.
- **FR-023**: The preview MUST offer Print Cashier Copy, Print Customer Copy, Print Both Copies, and Close/Skip; Print Both Copies MUST submit cashier copy first then customer copy sequentially using the platform's built-in print pipeline exposed through a new whitelisted, least-privilege bridge following existing security patterns.
- **FR-024**: Print failures MUST surface a recoverable error without affecting the recorded payment; Close/Skip MUST reset the POS to an empty order with the sale intact.
- **FR-025**: Receipt restaurant identity (name, address, phone, footer) MUST come from the settings store when configured; defaults apply otherwise ("Delicious Restaurant"; optional lines omitted when empty). Settings editing lives on the System screen for authorized roles, stored via the existing key/value mechanism (no schema change).

**Kitchen**

- **FR-026**: Kitchen tickets MUST show order number, elapsed time, items with quantities, status badge mapping QUEUED→New, PREPARING→Preparing, READY→Ready, SERVED/COMPLETED→Completed, and order notes/instructions where present; advancement uses the existing transition rules only.
- **FR-027**: Auto-refresh MUST continue at the current cadence without full-board flicker or scroll displacement.

**Menu / Inventory / Drawer / Reports / Users / System**

- **FR-028**: Menu administration MUST provide search, category management, item tables with `Rs.` price/availability/status, and add/edit/delete guarded by confirmation dialogs, preserving soft-delete vs hard-delete behavior.
- **FR-029**: Inventory MUST provide search/filters, quantity columns, OK/LOW/OUT-of-stock status indication, the existing adjust-with-reason workflow, and the movements ledger.
- **FR-030**: Cash Drawer MUST present opening float, expected cash, manager counted-cash close with variance, session history, and current day/shift status — all in `Rs.` using authoritative existing computations.
- **FR-031**: Reports MUST provide date-range filters, summary cards, sales tables, and payment-method breakdown matching current numbers exactly, in `Rs.`, with loading/empty/error states per section.
- **FR-032**: Users administration MUST preserve create/role-select/activate/deactivate and the ADMIN-only audit view; System MUST retain the health check (checking/operational/failure with retry) and add the Restaurant Profile editor per FR-025.

**Quality attributes**

- **FR-033**: Body text contrast MUST meet WCAG AA (≥ 4.5:1); focus states MUST be visible; destructive actions MUST require confirmation; error messages MUST be specific and actionable.
- **FR-034**: Every async surface MUST implement loading, empty, and error states (raising the current baseline where most screens have none).
- **FR-035**: Primary layouts MUST be optimized for 1366×768, 1440×900, and 1920×1080 desktop windows (Electron min size honored), desktop-first over mobile.
- **FR-036**: The redesign MUST NOT add unnecessary runtime dependencies, unnecessary network/IPC chatter, or perceptibly slower screen loads versus the current implementation.

**Testing & safety**

- **FR-037**: Existing unit/integration tests MUST continue passing unmodified in their business assertions; Playwright E2E selectors MAY be updated only in deliberate lockstep with renamed markup, never by deleting tests to force passes.
- **FR-038**: New verification MUST cover: currency formatting (unit), receipt copy content/labels (component/E2E), print-both sequencing (E2E or documented manual QA where hardware-bound), dashboard real-data accuracy, and role-based shell visibility for all five roles.
- **FR-039**: The database schema, existing RPC contracts consumed today, and authentication/authorization behavior MUST remain unchanged apart from additive capabilities explicitly specified here (settings reads/writes, print bridge).

### Key Entities

- **DisplayMoney**: The presentation concept wrapping an internal integer minor-unit amount together with its fixed display currency (PKR); defines the single canonical textual rendering used by all surfaces.
- **ReceiptCopy**: One labeled portion of a receipt — type (CASHIER or CUSTOMER) plus the shared content set (header/identity, order metadata, line items, totals block, payment block, footer). Both copies derive from the same payment-result data.
- **RestaurantProfile**: Configured identity attributes (name, address, phone, receipt footer) sourced from the settings store; optional fields degrade gracefully on receipts.
- **NavigationModule**: A sidebar entry with target screen, applicable roles, and active-state behavior; derived from existing role definitions.
- **Ticket**: Kitchen work unit presentation combining order number, elapsed time, itemized quantities, mapped public status, and instructions.

---

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: 100% of audited monetary displays (minimum: POS tiles, cart, discount, tax, totals, checkout, tendered, change, drawer float/expected/variance/history, reports cards and tables, dashboard cards, inventory monetary fields, both receipt copies) render with the `Rs.` prefix; an automated repository scan of user-facing strings finds zero occurrences of `$`, "USD", "EUR", or "GBP".
- **SC-002**: A trained cashier completes a 3-item cash sale — from signed-in POS to receipt preview — in ≤ 45 seconds and ≤ 20 interactions at 1366×768.
- **SC-003**: The receipt preview appears within 2 seconds of payment confirmation on reference hardware with a local database.
- **SC-004**: "Print Both Copies" submits two sequentially ordered print jobs (cashier then customer) completing within 15 seconds combined on a working printer; the offline-printer path shows a recoverable error within 5 seconds with the sale unaffected.
- **SC-005**: Kitchen staff identify the next ticket to act on within 3 seconds on a 20-ticket board and advance any ticket with exactly one primary interaction; board updates arrive within the existing ~5-second polling cadence.
- **SC-006**: All primary flows (POS→checkout→receipt, kitchen advance, menu CRUD, inventory adjust, drawer open/close, report generation, dashboard view) are fully operable at 1366×768 with no horizontal scrolling and no obscured controls.
- **SC-007**: The existing automated suites (unit + integration + E2E) pass with business assertions unchanged; any selector updates are paired, documented, and justified.
- **SC-008**: Application startup-to-login and screen-to-screen navigation feel immediate (≤ 3 seconds cold start to interactive login; ≤ 300 ms perceived switch between already-loaded tabs on reference hardware) with zero new runtime dependencies added.
- **SC-009**: Signing in as each of the five roles shows precisely the permitted module set (verified against existing server permissions) — 100% agreement across roles, with server still enforcing denial on any unauthorized attempt.
- **SC-010**: Manual QA across the phase checklist reports 100% of pre-existing features still functioning identically (same inputs → same outputs/messages) post-redesign.

---

## Assumptions

1. **Currency is display-level only.** Storage remains integer minor units; PKR formatting is applied at the presentation boundary. (Rupees map 1:100 to the existing units, preserving all current arithmetic.)
2. **Receipt paper/format**: default output targets standard narrow POS-style receipts via the platform's built-in print pipeline; a system print dialog fallback is acceptable where silent printing is unavailable. No vendor SDKs or hardware-specific drivers are introduced.
3. **Restaurant profile defaults**: name defaults to "Delicious Restaurant"; address/phone/footer start blank and are omitted from receipts until configured. Editing is ADMIN/MANAGER-scoped like other configuration-adjacent actions.
4. **Language**: English UI text throughout (matches current app); no localization work in scope.
5. **CARD payments remain record-only** (no gateway integration), as today.
6. **No new npm runtime dependencies** are required to deliver any requirement in this specification.
7. **Existing pinned E2E selectors** (`.login-card h1`, `.shell-nav`, `[data-testid="health-ok"]`, etc.) are treated as a contract: preserve names where sensible; otherwise rename in the same change as the corresponding test update.
8. The Dashboard's average-order-value is a display-only division of existing reported figures and does not constitute a new business calculation.

## Phased Implementation Strategy

1. **Audit** — freeze this document's current-state facts; confirm build/test/lint green baseline.
2. **Design system** — tokens, global stylesheet replacement, shared primitives (Button…Confirmation), currency formatter + unit tests; sweep all `$` usages to the formatter.
3. **Application shell** — sidebar/top bar/status/active-nav/role filtering/sign-out; keep E2E selectors stable or update lockstep.
4. **Dashboard** — real-data cards, quick actions, empty/loading/error handling.
5. **POS** — search, categories, cards, cart interactions, confirmations, keyboard flow.
6. **Checkout** — payment modal with live change, split/partial preservation, error states.
7. **Receipt/Cashier Copy/Customer Copy/Print Both** — preview UI, print bridge (additive IPC), settings-backed restaurant profile, failure paths.
8. **Kitchen** — ticket redesign, status mapping, flicker-free refresh.
9. **Menu** — tables/forms/confirmations with `Rs.` pricing.
10. **Inventory** — status badges, filters, adjust flow polish.
11. **Cash Drawer** — session cards, variance presentation, history.
12. **Reports** — filters, summary cards, breakdown tables, per-section states.
13. **Users/System** — administration polish + Restaurant Profile editor.
14. **Final visual polish** — spacing/contrast/focus/disabled-state pass; 1366/1440/1920 layout QA.
15. **Testing** — new unit/component/E2E additions per FR-038; full suite run.
16. **Build** — production build + packaging sanity (`npm run build`, electron-builder config untouched).
17. **Manual QA** — scripted pass across Stories 1–7 acceptance scenarios; sign-off against Final Acceptance Criteria.

## Final Acceptance Criteria

- Existing functionality remains operational (all Stories' "independent test" passes).
- Existing database remains intact and schema-unchanged.
- Existing APIs/RPC contracts remain functional and unbroken.
- Authentication remains functional (first-run bootstrap, login, logout, session expiry).
- Authorization remains functional and server-enforced for all five roles.
- POS remains functional (search, categories, cart, discounts, tax, totals, clear).
- Payment remains functional (cash change, card, split/partial, refunds).
- Kitchen remains functional (board, transitions, notes).
- Inventory remains functional (create, adjust, ledger, low-stock).
- Reports remain functional (identical figures for identical ranges).
- Receipt preview exists and renders the real payment payload.
- CASHIER COPY exists, labeled, with the full field set.
- CUSTOMER COPY exists, labeled, with the equivalent field set.
- Print Both Copies works where the platform print pipeline supports sequential jobs (cashier first, customer second), with graceful degradation elsewhere.
- All monetary values display in `Rs.`/PKR via the centralized formatter.
- No dollar or other foreign-currency symbols/codes remain visible in the UI.
- The finished interface presents as a professional commercial restaurant POS, not default HTML.
- Existing tests pass with business assertions intact; new tests cover the new requirements.
