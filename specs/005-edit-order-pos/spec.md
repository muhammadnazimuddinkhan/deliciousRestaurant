# Feature Specification: Edit Existing Order in Current Sale Screen

**Feature Branch**: `005-edit-order-pos`  
**Created**: 2026-08-25  
**Status**: Draft  
**Input**: User description: "Modify the Delicious Restaurant POS so that when an existing order is selected from the Orders section—for example, searching for Order #1500 and opening it—it must load the order directly into the current POS/New Sale screen instead of opening the order in a separate window."

## User Scenarios & Testing _(mandatory)_

### User Story 1 - Open an Existing Order in the Current Sale Screen (Priority: P1)

A cashier needs to correct an order a customer just changed (e.g., Order #1500). From the Orders screen, the cashier searches for the order and chooses to open/edit it. Instead of a separate window or dialog, the order loads directly into the current New Sale/sale-taking screen, filling the cart with the order's items, quantities, prices, discounts, totals, customer name, table label, and notes. The cashier continues working in the familiar sale screen without switching context.

**Why this priority**: This is the core of the feature — without loading the order into the current sale screen, no editing workflow exists. It eliminates context-switching between screens/dialogs, which is the primary pain point.

**Independent Test**: Can be fully tested by creating an order with known items and details, searching for it on the Orders screen, clicking open/edit, and verifying the current sale screen shows that order's exact contents with no additional window opened.

**Acceptance Scenarios**:

1. **Given** an existing editable order (#1500) with items, quantities, discounts, and customer/table details, **When** the cashier searches for it on the Orders screen and clicks Open/Edit, **Then** the application stays on the main sale screen (no separate window or dialog opens) and the cart shows exactly that order's line items, quantities, unit prices, discounts, totals, customer name, table label, and notes.
2. **Given** the same order opened for editing, **When** the cashier looks at the sale screen, **Then** it clearly indicates edit mode — including which order number is being edited — so it cannot be confused with a brand-new sale.
3. **Given** an order that business rules treat as read-only (e.g., already paid, completed, cancelled, or refunded), **When** the cashier views it from the Orders screen, **Then** its content cannot be modified through this flow, consistent with existing rules.

---

### User Story 2 - Modify the Loaded Order and Save Without Duplicating (Priority: P1)

With Order #1500 loaded in the sale screen, the cashier adds an item, removes another, changes quantities, adjusts an applicable discount (where their role permits), and updates the customer's name and table label. Totals update live as they work. When the cashier saves, the changes are written back to Order #1500 itself — same identity, same order number — and no new order appears anywhere in the system.

**Why this priority**: Saving correctly against the original order is what makes this "editing" rather than re-entry; creating duplicates would corrupt sales records and reports.

**Independent Test**: Can be fully tested by opening an existing order in the sale screen, changing items/details, saving, then searching for the original order number on the Orders screen and confirming the updated contents appear under the same order number and no extra order was created.

**Acceptance Scenarios**:

1. **Given** an order loaded for editing, **When** the cashier adds items, removes items, or changes quantities, **Then** subtotal, discounts, tax, and total recalculate immediately with each change.
2. **Given** an order loaded for editing by a role permitted to change discounts, **When** the cashier modifies the discount, **Then** totals reflect the change; when the role is not permitted, discount controls are unavailable or blocked with a clear message.
3. **Given** edited items and/or customer/table details, **When** the cashier saves, **Then** the existing order is updated in place — the original order number is preserved, and the count of orders in the system does not increase.
4. **Given** a saved edit, **When** any user views the order afterward, **Then** the saved items, details, and recalculated totals are shown.
5. **Given** two staff members viewing the same order and one saves a change while the other still has an older copy open, **When** the second attempts to save conflicting edits, **Then** the system warns about the conflict and does not silently overwrite the other person's change.

---

### User Story 3 - Discard Changes Safely (Priority: P2)

A cashier opens Order #1500, starts adjusting items, then realizes the customer actually wanted the original order. The cashier clicks Discard/Cancel Changes; the stored order remains exactly as it was, and the sale screen returns to a clean, ready-for-a-new-sale state.

**Why this priority**: Staff must have a safe way out of an edit; without it, accidental modifications could only be fixed manually and trust in the tool drops. It builds directly on Stories 1–2.

**Independent Test**: Can be fully tested by noting an order's stored contents, opening it for editing, making several changes, discarding, and verifying the stored order is unchanged and the sale screen is empty/new-sale-ready.

**Acceptance Scenarios**:

1. **Given** unsaved edits on a loaded order, **When** the cashier clicks Discard/Cancel Changes, **Then** all edits are abandoned, the stored order remains identical to before editing, and the sale screen returns to a clean new-sale state.
2. **Given** unsaved edits, **When** the cashier attempts to leave the sale screen or start a new sale, **Then** the system asks whether to discard the changes instead of losing them silently.

---

### User Story 4 - Cancel the Whole Order with Confirmation (Priority: P2)

A customer cancels their order entirely. From the Orders screen (or while the order is loaded), the cashier triggers Cancel Order. The system asks for confirmation first. After confirming, the existing order's status becomes cancelled — the record is kept for history and reporting, nothing is deleted, and no replacement order is created.

**Why this priority**: Cancellation is a routine front-of-house need; doing it status-only preserves audit history. Confirmation prevents irreversible mistakes. It depends on the order-record model but not on the in-screen editing flow, so it can ship independently of Story 3.

**Independent Test**: Can be fully tested by cancelling an existing editable order through the flow, confirming the prompt, then searching the Orders list and seeing the order marked cancelled with its history intact and no new orders created.

**Acceptance Scenarios**:

1. **Given** an existing cancellable order, **When** the cashier chooses Cancel Order, **Then** a confirmation prompt is shown before anything changes.
2. **Given** confirmation given, **When** the cancellation completes, **Then** the same order's status shows as cancelled in the Orders list, its record/history remains available, and no duplicate order exists.
3. **Given** confirmation declined, **When** the cashier dismisses the prompt, **Then** the order remains in its previous state.

---

### User Story 5 - Take Payment Against the Edited Order (Priority: P3)

After editing Order #1500 (say the guest added a dessert), the cashier proceeds straight through the normal payment flow from the same sale screen. Payment completes against Order #1500 itself — the receipt, totals, and payment records attach to the existing order — and the sale screen returns to a clean state afterwards.

**Why this priority**: Completing the journey end-to-end avoids the dangerous failure mode of charging twice or leaving an orphaned unpaid order. It is last because it depends on Stories 1–2 being in place.

**Independent Test**: Can be fully tested by editing an existing unpaid order, completing payment through the normal flow, and verifying the payment and final status are attached to the original order number with no second order created.

**Acceptance Scenarios**:

1. **Given** an edited unpaid order loaded in the sale screen, **When** the cashier completes the normal payment flow, **Then** the payment is recorded against the same existing order and the order reaches its paid/final state under the original order number.
2. **Given** payment completed on the edited order, **When** the cashier searches Orders for that number, **Then** the order shows its paid/final status with the post-edit totals, and the sale screen is ready for a fresh sale.

---

### Edge Cases

- What happens when the order is modified by someone else (another terminal/staff member) while it is open for editing? The editor must be warned on save and must not silently overwrite; they are offered reload/discard options.
- What happens when the order becomes non-editable (paid/cancelled elsewhere) mid-edit? Further content edits are blocked with a clear explanation; the cashier can view or discard their local copy safely.
- What happens when search finds no matching order, or multiple matches? Clear "no results" feedback; the list/search behavior follows existing Orders-screen conventions.
- What happens when saving fails (service error)? An error message is shown, the cashier's in-progress edits remain intact so they can retry or discard, and no partial write occurs.
- What happens when all items are removed from an edited order? Follows existing business rules for empty orders (an empty draft may be saved per current rules; otherwise saving is blocked with guidance).
- What happens when the cashier navigates away or closes the app with unsaved edits? The system warns rather than silently dropping work.
- What happens when a non-cashier-restricted action (like discount change) is attempted by an unauthorized role? Blocked with clear feedback, consistent with current permission rules.

## Requirements _(mandatory)_

### Functional Requirements

- **FR-001**: System MUST load an order selected via Open/Edit on the Orders screen directly into the current sale/New Sale screen within the same application window, without opening any additional window or modal dialog as the editing surface.
- **FR-002**: When an order is loaded for editing, the sale screen MUST display its line items (names, quantities, unit prices), applied discounts, calculated totals, customer name, table label, and notes exactly as stored.
- **FR-003**: While editing an existing order, the sale screen MUST visibly indicate edit mode and identify the order number being edited, clearly distinguishing it from a new sale.
- **FR-004**: In edit mode, users MUST be able to add menu items, remove items, change item quantities, modify discounts where their role permits, and update customer name, table label, and notes.
- **FR-005**: Totals (subtotal, discount, tax, total) MUST recalculate automatically and immediately as cart contents or discounts change.
- **FR-006**: Saving an edited order MUST update the existing order record in place, preserving its original order identifier and order number, and MUST NOT create any new order record.
- **FR-007**: Saving MUST apply the system's existing order-update validation, business rules, and permissions — no duplicated or bypassed order-management logic.
- **FR-008**: System MUST detect when a loaded order has been changed elsewhere since it was opened and MUST require the cashier to resolve the conflict (reload or discard) rather than silently overwriting.
- **FR-009**: A Discard/Cancel Changes action MUST abandon all unsaved edits, leave the stored order untouched, and return the sale screen to a clean new-sale state.
- **FR-010**: With unsaved edits present, the system MUST warn before navigating away from the sale screen or starting a new sale, requiring explicit confirmation before discarding.
- **FR-011**: A Cancel Order action MUST require explicit user confirmation, then set the existing order's status to cancelled without deleting the record or creating a replacement; prior history remains accessible.
- **FR-012**: Payment taken from the sale screen while editing an order MUST be recorded against that same existing order; completing payment MUST NOT create a second order or sale.
- **FR-013**: After a save, cancel, or completed payment, the Orders screen MUST show the order's updated status and data immediately upon next view/search, without requiring an app restart.
- **FR-014**: The normal new-sale workflow MUST behave exactly as before when no order is loaded for editing (no regression).
- **FR-015**: Role-based permissions MUST be enforced throughout editing (e.g., discount restrictions follow existing policy), with unauthorized actions blocked and explained.
- **FR-016**: Loading state MUST be indicated while an order is being fetched for editing; failures MUST surface a clear error without opening a broken edit session.
- **FR-017**: Save errors MUST preserve the cashier's in-progress edits and display an actionable error message; no partial writes may occur.

### Key Entities _(include if feature involves data)_

- **Order**: A single sale record identified by a permanent order ID/number; carries status (draft → confirmed → paid/completed, plus cancelled/refunded terminal states), customer name, table label, notes, discount information, money totals, and timestamps. It is the single source of truth that editing updates in place.
- **Order Line Item**: A menu item snapshot on an order (name, unit price, quantity, line total); added/removed/re-quantified during editing but always belonging to the same parent order.
- **Payment**: Money captured against an order; during this flow it must reference the pre-existing order being edited, not a newly created one.

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: From an Orders-screen search result, a cashier reaches the fully loaded, editable order in the current sale screen in at most 2 clicks and 2 seconds.
- **SC-002**: In 100% of edit-save test runs, the original order number is preserved and zero unintended duplicate orders are created.
- **SC-003**: In 100% of discard runs, the stored order is byte-for-byte equivalent to its pre-edit state and the sale screen returns to a usable new-sale state within 1 second.
- **SC-004**: Cart totals update within 1 second of any item, quantity, or discount change.
- **SC-005**: After save, cancel, or payment, searching the same order number on the Orders screen reflects the new state within one refresh cycle (≤ 5 seconds).
- **SC-006**: All pre-existing sale-flow behaviors and checks continue to pass unchanged (zero regressions in the existing automated suite).
- **SC-007**: In usability testing, cashiers complete the full "find → edit → save" journey unassisted on their first attempt in at least 90% of trials, citing the familiar sale screen as the reason.

## Assumptions

- Only orders permitted by existing business rules (draft/confirmed, not yet finalized) can be opened for content editing; finalized orders (paid, completed, cancelled, refunded) remain read-only through this flow, matching current behavior.
- The Orders screen operates on the current business day's orders, consistent with today's listing behavior; editing applies to those orders.
- Discount modification follows the existing manager/admin-only restriction; other roles see it disabled or blocked.
- Cancellation eligibility follows existing rules (only orders in cancellable states).
- The single-application-window model is preserved; "separate window" refers to any secondary window/modal used as an editing surface today.
- Concurrent-edit protection reuses the existing freshness/conflict detection rather than inventing new locking schemes.
