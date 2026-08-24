---
id: 0001
title: pos-ui-redesign-pkr-receipts
stage: spec
date: 2026-08-24
surface: opencode-cli
model: ox-alpha (x-preview-f-free)
feature: 003-pos-ui-redesign
branch: 003-pos-ui-redesign
user: M.RAHEEM
command: /sp.specify
labels: [spec, ui-ux, pkr, receipts, pos]
links:
  spec: specs/003-pos-ui-redesign/spec.md
  ticket:
  adr:
  pr:
files:
  - specs/003-pos-ui-redesign/spec.md
  - specs/003-pos-ui-redesign/checklists/requirements.md
tests:
  - none-yet (spec phase; existing suites must remain valid per spec FR-037)
---

## Prompt

```markdown
# Currency Requirement — IMPORTANT

The Delicious Restaurant POS is a Pakistan-based restaurant application.

All monetary values throughout the entire application MUST use **Pakistani Rupees (PKR)**.

## Mandatory Rules

- Use **PKR / Rs.** for all currency displays.
- Do NOT use `$`.
- Do NOT display USD.
- Do NOT display EUR, GBP, or any other foreign currency.
- POS prices must be displayed in PKR.
- Subtotal must be displayed in PKR.
- Discount must be displayed in PKR where applicable.
- Tax must be displayed in PKR where applicable.
- Grand Total must be displayed in PKR.
- Amount Tendered must be displayed in PKR.
- Change must be displayed in PKR.
- Cash Drawer amounts must be displayed in PKR.
- Sales reports must be displayed in PKR.
- Dashboard financial figures must be displayed in PKR.
- Inventory monetary values must be displayed in PKR where applicable.
- Payment screens must display PKR.
- Receipt Cashier Copy must display PKR.
- Receipt Customer Copy must display PKR.
- Receipt "Print Both Copies" output must display PKR.

## Formatting

Use one consistent currency formatter throughout the application.

Preferred display examples:

`Rs. 1,500`

`Rs. 25,000`

`Rs. 1,250.50`

If the existing application uses a different established numeric precision, preserve the existing financial precision while changing the currency display to PKR.

Do not modify the underlying financial/business calculations unnecessarily.

Before implementation, search the entire frontend for:

- `$`
- USD
- dollar
- currency formatting
- hardcoded currency symbols
- price formatting utilities

Replace inappropriate currency presentation with the application's centralized PKR formatter.

There must be no visible dollar/foreign-currency references anywhere in the finished Delicious Restaurant POS UI.

## Receipt

The receipt must clearly show Pakistani Rupees.

Example:

Subtotal: Rs. 1,350
Discount: Rs. 50
Tax: Rs. 130
TOTAL: Rs. 1,430
Payment: Cash
Tendered: Rs. 1,500
Change: Rs. 70

Both:

**CASHIER COPY**

and

**CUSTOMER COPY**

must use PKR.

## Acceptance Criterion

Search the completed frontend/UI/receipt implementation for `$`, USD, and dollar-related currency formatting.

No inappropriate foreign-currency display should remain.

The final application must consistently present restaurant financial information in **Pakistani Rupees (PKR)**.

Redesign the existing Delicious Restaurant Electron POS application UI/UX.

The application is already implemented, functional, tested, and running successfully. This is NOT a request to create a new application.

First inspect the existing repository, frontend, Electron architecture, existing pages/components, APIs, IPC, database integration, authentication, authorization, POS workflow, kitchen, menu, inventory, cash drawer, reports, users, system settings, and existing receipt/printing implementation.

Create a complete UI/UX redesign specification for the existing application.

## Core Principle

The existing business functionality must be preserved.

Do NOT redesign or rewrite the backend unnecessarily.

Do NOT change the database schema unless absolutely required.

Do NOT replace real APIs with mock data.

Do NOT remove working features.

The primary objective is to replace the current basic/default HTML appearance with a professional commercial restaurant POS interface.

## Design Direction

The new UI should be: Modern, Professional, Clean, Fast, Restaurant-focused, Cashier-friendly, Desktop-first, Consistent, Easy to operate, Suitable for a Windows Electron POS. Avoid default browser controls, amateur-looking layouts, unstyled HTML, random colors, excessive gradients, excessive animation, unnecessary decoration.

## Application Shell

Left sidebar navigation; top bar; current user; restaurant identity; application status; main content area; active navigation state; role-based navigation visibility; sign-out action. Navigation includes Dashboard, POS, Kitchen, Menu, Inventory, Cash Drawer, Reports, Users, System.

## Dashboard

Professional dashboard using existing real data: Today's sales, Today's orders, Average order value, Cash drawer status, Pending kitchen orders, Low-stock alerts, Recent transactions, Quick actions. No fake data.

## POS (highest priority)

Cashier-optimized layout: Search, Categories, Menu item cards, Current order/cart, Quantity controls, Remove item, Subtotal, Discount, Tax, Grand total, Payment action, Clear order, Existing order functionality. Fast mouse and keyboard operation.

## Checkout

Order number, Items, Subtotal, Discount, Tax, Grand total, Payment method, Amount tendered, Change, Payment confirmation. Do not change existing financial calculations.

## RECEIPT REQUIREMENT — IMPORTANT

Existing receipt functionality inspected first. Two copies required: CASHIER COPY (restaurant name/details if configured, order/receipt number, date, time, cashier, items, quantity, unit price, line total, subtotal, discount, tax, grand total, payment method, amount tendered, change, footer) and CUSTOMER COPY. Print workflow after successful payment: receipt preview, Print Cashier Copy, Print Customer Copy, Print Both Copies (sequential: cashier then customer), Close/Skip. Do not invent printer APIs; document existing receipt-printing architecture then define the safest enhancement.

## CURRENCY — MANDATORY

PKR/Rs everywhere (POS, menu prices, checkout, totals, drawer, reports, dashboard, inventory, receipts, both copies). Centralized currency formatting; no unnecessary modification of financial calculations.

## Kitchen

Fast kitchen interface: order number, time, items, quantity, status (New / Preparing / Ready / Completed), special instructions where supported.

## Menu

Search, categories, items, price, availability, status, add/edit/delete, confirmation dialogs.

## Inventory

Search, filters, stock quantity, low-stock status, out-of-stock status, existing actions; no calculation changes.

## Cash Drawer

Opening amount, cash transactions, cash sales, withdrawals, closing amount, reconciliation, current day/shift status — using existing authoritative data.

## Reports

Summary cards, date filters, tables, sales summaries, payment-method breakdown, PKR formatting; no calculation changes.

## Users and System

Users, roles, permissions, restaurant settings, system settings; preserve authorization rules.

## Shared Design System

Reusable components: Buttons, Inputs, Selects, Cards, Tables, Badges, Modals, Dialogs, Toasts, Tabs, Search, Loading states, Empty states, Error states, Confirmation dialogs, Receipt preview, Receipt printing. Define color system, typography, spacing, border radius, shadows, icons, interaction/focus/disabled/error states.

## Desktop Requirements

Optimize for 1366×768, 1440×900, 1920×1080. Desktop usability over mobile.

## Accessibility and Usability

Clear contrast, readable typography, keyboard navigation, visible focus states, clear labels, tooltips, confirmation for destructive actions, clear errors, loading states.

## Performance

No unnecessary dependencies, animations, API requests, or rendering cost.

## Testing Requirements

Verification for authentication, authorization, POS, checkout, payment, receipt preview, Cashier Copy, Customer Copy, Print Both Copies, PKR display, kitchen, menu, inventory, drawer, reports, users, system settings. Existing tests remain valid; do not delete tests to make them pass.

## Implementation Safety

Document before implementation: frontend architecture; UI pages; reusable components; receipt architecture; printing mechanism; printing IPC; APIs; auth/authz; tests; files expected to change. Provide phased implementation strategy (Audit → Design system → Shell → Dashboard → POS → Checkout → Receipt/Copies/Print Both → Kitchen → Menu → Inventory → Drawer → Reports → Users/System → Polish → Testing → Build → Manual QA).

## Final Acceptance Criteria

Functionality, DB, APIs, authn/authz, POS, payment, kitchen, inventory, reports, receipt printing all remain functional; Cashier Copy exists; Customer Copy exists; Print Both Copies exists where supported; all money displays PKR/Rs; no foreign currency remains; final UI looks like a professional commercial restaurant POS rather than default HTML.

IMPORTANT: This command is for SPECIFICATION ONLY. Do not begin broad implementation yet. First inspect the repository and produce the complete UI/UX redesign specification based on the actual existing codebase.
```

## Response snapshot

Specification completed on branch `003-pos-ui-redesign`.

1. **Branch/spec created**: `.specify/scripts/bash/create-new-feature.sh` produced branch `003-pos-ui-redesign` and `specs/003-pos-ui-redesign/spec.md`.
2. **Full codebase audit performed** (3 parallel exploration passes) and documented in the spec's "Current-State Audit": React 18/Vite/Electron 31 renderer with manual tab routing and 9 screen components; zero shared UI primitives; `money()` formatter hardcoding `$` duplicated in 4 files; only 2 whitelisted IPC channels (`rpc`, `health:check`); ~33 RPC operations with 5 roles and server-side guards; integer-cents money with half-up rounding; settings store limited to window size + log level; **no receipt rendering and no printing infrastructure at all** — `buildReceipt()` payload exists server-side but is discarded by PosView.
3. **Spec contents**: 7 prioritized user stories (POS, checkout, dual-copy receipts = P1), edge cases, 39 functional requirements grouped by Currency/Shell/Design system/Dashboard/POS/Checkout/Receipts/Kitchen/Management screens/Quality/Test-safety, key entities, 10 measurable success criteria (e.g., SC-001 automated scan proves zero `$`/USD/EUR/GBP; SC-002 cashier sale ≤45 s/≤20 interactions), assumptions, 17-phase implementation strategy, and final acceptance criteria preserving schema/APIs/tests unchanged.
4. **Key design decisions recorded as assumptions**: PKR is display-only over unchanged integer minor units via one centralized formatter; receipts target narrow POS format through the platform's built-in print pipeline exposed additively via the existing whitelisted bridge pattern (Print Both = sequential cashier→customer jobs); restaurant profile stored in the existing key/value settings table (no schema change) with "Delicious Restaurant" fallback.
5. **Quality checklist**: `specs/003-pos-ui-redesign/checklists/requirements.md` — all 16 items PASS on iteration 1; 0 [NEEDS CLARIFICATION] markers (informed defaults documented).
6. **PHR**: this record, `history/prompts/003-pos-ui-redesign/0001-pos-ui-redesign-pkr-receipts.spec.prompt.md`.

## Outcome

- ✅ Impact: Specification phase complete; implementation intentionally not started (spec-only command honored)
- 🧪 Tests: No code changed; baseline test suites untouched; spec FR-037 pins them as must-stay-valid
- 📁 Files: specs/003-pos-ui-redesign/spec.md (new), specs/003-pos-ui-redesign/checklists/requirements.md (new), history/prompts/003-pos-ui-redesign/0001-…spec.prompt.md (new)
- 🔁 Next prompts: `/sp.clarify` (optional) or `/sp.plan` for 003-pos-ui-redesign
- 🧠 Reflection: Biggest planning risk is the absent printing layer — mitigated by additive least-privilege print bridge reusing Electron's built-in pipeline and by making print failure non-blocking for recorded sales
- Failure modes observed: PowerShell execution policy blocks npm `.ps1` shims (worked around via `cmd /c`); user prompt contained duplicated template fragments ($ARGUMENTS artifacts) — resolved by treating the coherent feature text as authoritative
- Graders run and results (PASS/FAIL): spec quality checklist 16/16 PASS
- Prompt variant (if applicable): n/a
- Next experiment (smallest change to try): proceed to `/sp.plan`
