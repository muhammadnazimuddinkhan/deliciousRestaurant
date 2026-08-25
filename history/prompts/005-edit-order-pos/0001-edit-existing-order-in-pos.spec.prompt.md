---
id: 0001
title: edit existing order in pos
stage: spec
date: 2026-08-25
surface: opencode-cli
model: ox-alpha
feature: 005-edit-order-pos
branch: 005-edit-order-pos
user: M.RAHEEM
command: /sp.specify
labels: [spec, pos, orders, editing]
links:
  spec: specs/005-edit-order-pos/spec.md
  ticket:
  adr:
  pr:
files:
  - path: specs/005-edit-order-pos/spec.md
    action: created
  - path: specs/005-edit-order-pos/checklists/requirements.md
    action: created
tests:
  - status: not-run
    note: specification phase only; no code changes yet
---

## Prompt

Modify the **Delicious Restaurant POS** so that when an existing order is selected from the **Orders** section—for example, searching for **Order #1500** and opening it—it must load the order directly into the **current POS/New Sale screen** instead of opening the order in a separate window.

### Required Behavior

1. **Open Existing Order in Current POS**

   - When the cashier searches for an existing order and clicks **Open/Edit**, do not open a new window.
   - Navigate back to or reuse the existing **New Sale/POS screen**.
   - Load the selected order's items, quantities, prices, discounts, totals, customer information, and other relevant data into the POS cart.

2. **Edit Mode**

   - Clearly indicate that the POS is editing an existing order.
   - The cashier must be able to:

     - Add items
     - Remove items
     - Change quantities
     - Modify applicable discounts
     - Update customer/order information
     - Recalculate totals automatically

3. **Update Existing Order**

   - Saving an edited order must update the existing order.
   - Do **not** create a duplicate/new order.
   - Use the existing backend/API/database update mechanism wherever available (for example, `PUT/PATCH /orders/:id`).
   - Preserve the original order ID and order number.

4. **Discard Changes**

   - Provide a clear **Discard/Cancel Changes** action.
   - If the cashier discards the changes, the original order must remain unchanged.
   - Return the POS to a clean/new-sale state.

5. **Cancel Order**

   - If the business rules allow cancellation, provide a **Cancel Order** action.
   - Cancellation must update the existing order's status rather than deleting or creating another order.
   - Ask for confirmation before cancelling.

6. **Payment / Completion**

   - If the edited order is ready to complete, the cashier should be able to continue through the normal payment process from the same POS screen.
   - Payment must be associated with the existing order.
   - Do not accidentally create a second sale/order.

7. **Orders Screen**

   - After saving, cancelling, or completing an order, refresh the Orders list so the updated status and information are immediately visible.
   - Searching for the same order again must show its current state.

### Important Technical Requirements

- Reuse the existing POS/New Sale component instead of creating a separate order-edit window.
- Reuse existing backend services, APIs, database models, validation, and business rules.
- Do not duplicate order-management logic.
- Maintain the existing architecture and coding conventions.
- Do not break the existing New Sale workflow.
- Ensure order editing works correctly with the existing **Prisma + SQLite + Express + Electron + React + TypeScript** architecture.
- Preserve existing authentication/role permissions and audit/business rules.
- Handle loading, saving, errors, and unsaved changes properly.

### Acceptance Criteria

Test the complete workflow:

**Orders → Search Order #1500 → Open/Edit → Current POS/New Sale Screen → Modify Items → Save → Orders → Search #1500**

Expected result:

- No separate window opens.
- Order #1500 loads inside the existing POS screen.
- Changes modify Order #1500 rather than creating a new order.
- Discard restores the original order.
- Cancel changes the existing order's status.
- Payment/completion works against the same order.
- Orders list reflects the updated status.
- Existing POS functionality continues to work normally.

Before making changes, inspect the existing Orders, POS/New Sale, order API/service, database model, and navigation/window-management code. Implement the smallest clean architectural change necessary and then run the relevant unit, integration, and E2E tests.

## Response snapshot

Created branch `005-edit-order-pos` via create-new-feature.sh (next number 005 after highest 004 across local branches, remote refs, and specs dirs). Explored the codebase (single BrowserWindow with tab navigation; Open/Edit currently uses an in-page `OrderDetailModal`; backend exposes granular order-update operations with optimistic concurrency and role guards; statuses DRAFT/CONFIRMED/PAID/COMPLETED/CANCELLED/REFUNDED). Wrote `specs/005-edit-order-pos/spec.md` with 5 prioritized user stories (open-in-sale-screen P1, edit-and-save-in-place P1, discard P2, cancel-with-confirmation P2, pay-against-same-order P3), 7 edge cases, 17 functional requirements, key entities, 7 measurable success criteria, and documented assumptions. No [NEEDS CLARIFICATION] markers required — the input was fully detailed and remaining defaults were recorded under Assumptions. Quality checklist at `specs/005-edit-order-pos/checklists/requirements.md`: all items pass on first iteration. Ready for `/sp.clarify` (optional) or `/sp.plan`.

## Outcome

- ✅ Impact: Feature specification complete on branch 005-edit-order-pos; no production code touched.
- 🧪 Tests: None executed (spec phase); existing suite untouched and passing baseline assumed.
- 📁 Files: specs/005-edit-order-pos/spec.md (new), specs/005-edit-order-pos/checklists/requirements.md (new), this PHR.
- 🔁 Next prompts: /sp.clarify (optional) then /sp.plan for 005-edit-order-pos.
- 🧠 Reflection: Spec kept technology-agnostic per constitution while research findings informed realistic assumptions (in-page modal today, single-window tab nav, existing granular update ops).

## Evaluation notes (flywheel)

- Failure modes observed: none.
- Graders run and results (PASS/FAIL): checklist validation PASS (all 16 items, first iteration).
- Prompt variant (if applicable): N/A
- Next experiment (smallest change to try): plan phase should map FR-001..FR-017 onto the existing PosView/OrderDetailModal/rpc operations with minimal surface change.
