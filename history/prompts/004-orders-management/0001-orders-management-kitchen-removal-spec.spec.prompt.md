---
id: 0001
title: orders-management-kitchen-removal-spec
stage: spec
date: 2026-08-25
surface: opencode-cli
model: ox-alpha
feature: 004-orders-management
branch: 004-orders-management
user: M.RAHEEM
command: /sp.specify
labels: [spec, pos, orders, kitchen-removal]
links:
  spec: specs/004-orders-management/spec.md
  ticket:
  adr:
  pr:
files:
  - specs/004-orders-management/spec.md
  - specs/004-orders-management/checklists/requirements.md
tests:
  - none (specification phase; no code changes)
---

## Prompt

# Delicious Restaurant POS — Orders Management & Kitchen Removal

## Objective

Update the existing **Delicious Restaurant POS** application without creating a new project and without breaking any existing functionality.

### 1. Remove Kitchen

- Completely remove the **Kitchen** menu/icon from the sidebar.
- Remove the **Kitchen** button/icon/option from the POS screen.
- Remove only the Kitchen UI and its navigation references.
- Do **not** unnecessarily delete or modify existing backend/database functionality.

### 2. Add Orders Menu

Replace the Kitchen sidebar menu with a new **Orders** menu.

The Orders menu should open an **Order Management / Order Queue** page.

The Orders page must show all orders for the current business day, including orders that are:

- Pending
- Preparing
- Completed
- Cancelled

Completed and cancelled orders must remain visible in the day's order history.

### 3. Order Queue

The Orders page should display each order as a clear order card/row containing at least:

- Order number
- Order date
- Order time
- Customer/table information, if available
- Ordered items
- Quantity of each item
- Total amount
- Current order status

The queue must make it easy to understand how many orders have arrived and what their current status is.

### 4. Order Summary

At the top of the Orders page, provide summary information such as:

- Total Orders Today
- Pending Orders
- Preparing Orders
- Completed Orders
- Cancelled Orders

The counts must update automatically when order statuses change.

### 5. Search

Add a prominent **Search** option to the Orders page.

The user should be able to quickly search a large number of orders, for example when there are 100–150 orders in one day.

Search should support at least:

- Order number
- Customer name, if available

Search results should update quickly without requiring the user to manually browse through all orders.

### 6. Order Details

Clicking an order should open its complete details.

The detail view should show:

- Order number
- Date and time
- Customer/table information
- Complete item list
- Item quantities
- Item prices
- Subtotal
- Discounts, if applicable
- Total amount
- Current status

### 7. Edit Existing Orders from POS

Add an **Orders** option inside the POS interface as well.

From POS, the user should be able to:

1. Click **Orders**.
2. Search/select an existing order.
3. Open the complete order details.
4. Modify the order when editing is allowed.
5. Add items.
6. Remove items.
7. Change quantities.
8. Automatically recalculate the order total.
9. Save the changes to the same order.

Example:

> Customer originally ordered 2 Biryanis and 1 Cold Drink.
> Customer later asks to remove 1 Biryani and add another Cold Drink.
> The cashier should be able to open the existing order and make these changes instead of creating a duplicate order.

### 8. Cancelled Orders

If a customer cancels an order:

- Change the order status to **Cancelled**.
- Do not permanently delete the order.
- Keep the cancelled order in the day's history.
- Clearly display its cancelled status.
- Preserve its original order details for reference.

### 9. Completed Orders

Completed orders should remain available in the Orders history.

However, completed orders should normally be **read-only** to prevent accidental changes to finalized transactions.

Do not allow users to modify completed orders unless the existing application already has an authorized workflow for doing so.

### 10. UI/UX Requirements

Keep the design consistent with the existing Delicious Restaurant POS UI.

The new Orders interface should be:

- Clean
- Fast
- Easy to understand
- Suitable for a restaurant counter
- Usable when there are many orders
- Responsive within the existing desktop application

Do not redesign unrelated screens.

### 11. Data Integrity

Before making changes:

- Inspect the existing order/sales architecture.
- Reuse existing order and sales data/models wherever possible.
- Do not create duplicate order systems unnecessarily.
- Preserve existing database relationships.
- Do not break existing POS, sales, receipt, reporting, or payment functionality.
- If database changes are genuinely required, explain them before/after implementation and create the appropriate Prisma migration.

### 12. Implementation Rules

Follow the existing project architecture and coding conventions.

Before modifying code:

1. Inspect the existing Sidebar implementation.
2. Inspect the existing POS implementation.
3. Inspect existing Kitchen-related components/routes.
4. Inspect the existing Order/Sales data model and APIs.
5. Identify how order status is currently stored.
6. Reuse existing components and services wherever practical.

Do **not** create a parallel or duplicate architecture.

### 13. Verification

After implementation, verify:

- Kitchen is no longer visible in the sidebar.
- Kitchen is no longer visible inside POS.
- Orders appears in the sidebar.
- Orders page displays today's orders.
- Pending orders appear correctly.
- Preparing orders appear correctly.
- Completed orders remain in history.
- Cancelled orders remain in history.
- Search works by order number.
- Order details open correctly.
- Orders can be opened from POS.
- Editable orders can be modified.
- Adding/removing items recalculates totals correctly.
- Cancelled orders are preserved.
- Completed orders cannot be accidentally modified.
- Existing POS functionality still works.
- Existing sales/receipt/report functionality still works.
- Existing automated tests remain passing.
- Run lint and build after the changes.

### 14. Final Report

When finished, provide:

1. Files modified.
2. Components/pages created.
3. Any API changes.
4. Any database/schema changes.
5. Any Prisma migration required.
6. Tests executed and their results.
7. Build result.
8. Any remaining issues or limitations.

**Important:** This is an enhancement to the existing Delicious Restaurant POS. Do not create a new project, do not replace the existing architecture, and do not modify unrelated functionality.

## Response snapshot

Created feature branch `004-orders-management` (number 4 = highest existing 003 + 1; no prior `orders-management` branches/specs found across remote branches, local branches, and `specs/`).

Inspected existing architecture before writing the spec (read-only): sidebar/nav definitions in `src/renderer/App.tsx`, `KitchenView.tsx`, POS (`PosView.tsx` "Confirm → Kitchen" flow), order services/RPCs (`order.service.ts`, `server/rpc/index.ts`: `kitchen.board`, `kitchen.advance`), and the data model (`prisma/schema.prisma`: `Order.status` PENDING/CONFIRMED/CANCELLED/COMPLETED + `Order.kitchenStatus` QUEUED/PREPARING/READY/SERVED/COMPLETED; no dedicated customer-name/table fields — notes only; line items store name/price snapshots).

Wrote `specs/004-orders-management/spec.md` per template: 6 prioritized user stories (P1 queue+live summary, P1 search, P2 details, P2 edit-from-POS, P3 cancel-preserved, P3 completed-read-only), 9 edge cases, 22 functional requirements, key entities, 7 measurable success criteria, and documented assumptions (business day = local calendar date of creation; status vocabulary maps onto existing lifecycle; existing role permissions govern access; completed orders strictly read-only). Zero [NEEDS CLARIFICATION] markers — all ambiguities resolved with reasonable defaults.

Created `specs/004-orders-management/checklists/requirements.md`; all 16 quality checks pass on first validation pass.

## Outcome

- ✅ Impact: Feature specified without code changes; branch `004-orders-management` created and checked out; spec ready for `/sp.clarify` or `/sp.plan`.
- 🧪 Tests: None run (specification phase); validation limited to spec-quality checklist (16/16 pass).
- 📁 Files: specs/004-orders-management/spec.md (new), specs/004-orders-management/checklists/requirements.md (new), history/prompts/004-orders-management/0001-orders-management-kitchen-removal-spec.spec.prompt.md (this record).
- 🔁 Next prompts: /sp.clarify (optional) → /sp.plan.
- 🧠 Reflection: Existing app already models statuses (PENDING/CONFIRMED/CANCELLED/COMPLETED + kitchen sub-states); spec deliberately stays technology-agnostic while assumptions pin status mapping so planning can reuse the current model with minimal/no schema change.

## Evaluation notes (flywheel)

- Failure modes observed: PowerShell→WSL nested-quote mangling when invoking bash -c with embedded quotes (script saw empty description arg); fixed via wrapper script reading description from temp file.
- Graders run and results (PASS/FAIL): spec-quality checklist PASS (16/16).
- Prompt variant (if applicable): n/a
- Next experiment (smallest change to try): n/a
