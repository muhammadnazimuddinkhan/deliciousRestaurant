# Feature Specification: Orders Management & Kitchen Removal

**Feature Branch**: `004-orders-management`
**Created**: 2026-08-25
**Status**: Draft
**Input**: User description: "Delicious Restaurant POS — Orders Management & Kitchen Removal. Replace the Kitchen screen with a full Orders management page (today's order queue with summary counts, search, order details), add order editing from the POS, keep cancelled/completed orders visible in day history, and remove all Kitchen UI and navigation references without breaking existing functionality."

## User Scenarios & Testing _(mandatory)_

### User Story 1 - Today's Order Queue with Live Summary (Priority: P1)

A cashier or manager opens the new **Orders** page from the main navigation. The page shows every order placed during the current business day — pending, in preparation, completed, and cancelled — as clear order cards. At the top, a summary strip shows how many orders exist today and how many are in each status. When any order changes status anywhere in the app, the cards and summary reflect it without the user manually reloading.

The previous **Kitchen** entry point is gone: it no longer appears in the main navigation nor anywhere on the POS screen. Staff who previously used the Kitchen screen use the Orders page instead.

**Why this priority**: This is the core value — one place that answers "what orders exist today and what state is each in?" Without it, none of the other stories have a home.

**Independent Test**: Create several orders in different statuses, open the Orders page, verify every card's fields (number, date, time, customer/table if available, items with quantities, total, status) and verify the five summary counts; change one order's status and confirm counts/cards update automatically.

**Acceptance Scenarios**:

1. **Given** a business day with 3 pending, 2 preparing, 5 completed, and 1 cancelled order, **When** an authorized user opens the Orders page, **Then** all 11 orders appear as cards showing order number, date, time, customer/table info when available, ordered items with quantities, total amount, and current status, and the summary shows Total 11 / Pending 3 / Preparing 2 / Completed 5 / Cancelled 1.
2. **Given** the Orders page is open, **When** an order moves from preparing to completed (from any workstation), **Then** its status label updates and the Pending/Preparing/Completed/Cancelled counts adjust automatically with no manual refresh.
3. **Given** any signed-in user viewing the main navigation or the POS screen, **When** they inspect available options, **Then** no Kitchen option exists, and an Orders option does.
4. **Given** a brand-new business day with no orders yet, **When** the Orders page is opened, **Then** a clear empty state is shown with zeroed summary counters.

---

### User Story 2 - Fast Order Search (Priority: P1)

During a busy day (100–150+ orders), a cashier needs to find one specific order — e.g., a customer says "I ordered half an hour ago." The cashier types into a prominent search field at the top of the Orders page and results filter instantly by order number, or by customer name where such information was captured. No scrolling through the full list required.

**Why this priority**: With high daily volume, manual scanning of the queue becomes unusable; search is what keeps the feature viable at scale.

**Independent Test**: Seed 150 same-day orders, type a known order number into search, and verify only matching orders remain within about a second; repeat with a customer name.

**Acceptance Scenarios**:

1. **Given** 150 orders today, **When** the user types an exact existing order number, **Then** only that order is listed within approximately one second of typing.
2. **Given** orders captured with a customer name, **When** the user types part of that name (case-insensitive), **Then** all matching orders are listed.
3. **Given** a search term matching nothing, **When** results settle, **Then** a clear "no matching orders" message is shown and clearing the box restores the full day list.

---

### User Story 3 - Complete Order Details (Priority: P2)

From the queue or search results, clicking any order opens its complete details: order number; date and time; customer/table information if available; the full item list with per-item prices and quantities; subtotal; discount (with reason, if applied); tax; total amount; payment status/information where applicable; and the current status.

**Why this priority**: Details are needed to answer customer questions and to decide whether/how to edit, but viewing depends on the queue (Story 1) existing first.

**Independent Test**: Open details for an order with items, a discount, and a payment, and verify every listed field matches what was entered at sale time.

**Acceptance Scenarios**:

1. **Given** an order with 3 line items, a discount, and tax, **When** the user opens its details, **Then** item names, unit prices, quantities, line totals, subtotal, discount, tax, grand total, timestamps, and status are all displayed correctly.
2. **Given** any order card in the queue, **When** clicked, **Then** its detail view opens without navigating away from the day's queue context.

---

### User Story 4 - Edit an In-Progress Order from POS (Priority: P2)

A customer who already ordered returns to the counter: "remove one biryani and add another cold drink." The cashier clicks **Orders** inside POS, searches for and selects the existing order, reviews its details, adds/removes items or changes quantities — totals recalculate automatically after each change — and saves. The changes apply to the _same_ order number; no duplicate order is created. Editing is allowed only for orders still in progress (pending or preparing); completed orders open read-only.

**Why this priority**: Prevents duplicate orders and wrong totals — a daily operational pain point — but it builds on the queue/search/details foundations above.

**Independent Test**: Create a pending order with 2× Biryani + 1× Cold Drink, edit it to 1× Biryani + 2× Cold Drink via POS Orders, save, reopen it, and verify the same order now shows exactly those lines and the recalculated total.

**Acceptance Scenarios**:

1. **Given** a pending order with 2 Biryanis and 1 Cold Drink, **When** the cashier removes 1 Biryani, adds 1 Cold Drink, and saves, **Then** the same order number now contains 1 Biryani and 2 Cold Drinks with a recalculated total, and no second order exists.
2. **Given** an editable order open in the editor, **When** the cashier adds, removes, or re-quantifies items, **Then** the displayed subtotal/tax/total update immediately with each change before saving.
3. **Given** an in-progress order whose saved edit succeeds, **When** the queue is viewed afterwards, **Then** the order reflects the updated contents and updated timestamp.

---

### User Story 5 - Cancel Without Deleting (Priority: P3)

A customer cancels an order. The cashier sets the order's status to Cancelled. The order is not deleted: it remains in the day's history, clearly labelled as cancelled, with its original items, quantities, and amounts preserved exactly as they were for reference (e.g., end-of-day questions).

**Why this priority**: Important for auditability and dispute resolution but needed less frequently than the viewing/editing flows.

**Independent Test**: Cancel a pending order, verify it stays visible in the day list marked Cancelled, then reopen its details and verify original items/amounts are unchanged.

**Acceptance Scenarios**:

1. **Given** a pending order, **When** the user cancels it and confirms, **Then** the status becomes Cancelled everywhere it appears and the record remains in the day's history.
2. **Given** a cancelled order, **When** its details are opened, **Then** the original items, quantities, prices, and totals are preserved and displayed unchanged.

---

### User Story 6 - Completed Orders Are Visible but Read-Only (Priority: P3)

Completed orders remain in the day's history so managers can review them, but their contents cannot be accidentally changed: the system offers no content editing for finalized orders (payments/receipts/reports stay consistent). Cancellation of completed orders likewise follows the application's existing authorized workflows only.

**Why this priority**: A protective constraint rather than a new capability; it must hold, but it defines behavior _of_ the feature more than net-new user value.

**Independent Test**: Attempt to modify items/quantities of a completed order through the UI and verify no editing path is offered and the order remains unchanged.

**Acceptance Scenarios**:

1. **Given** a completed order, **When** opened from the queue or POS Orders, **Then** it displays read-only with no editable fields or save action for order contents.
2. **Given** a completed order, **When** a user attempts any modification through the interface, **Then** the system prevents it and the order data remains unchanged.

---

### Edge Cases

- What happens when there are zero orders today? → Empty state with all summary counters at zero; no error.
- What happens when search matches nothing? → Explicit "no matching orders" feedback; clearing search restores the full list.
- What happens when an order has no customer/table info? → Card/detail omit that section gracefully instead of showing blank labels.
- What happens when two users view/edit the same order concurrently? → The later save is rejected with a clear message rather than silently overwriting the other user's changes.
- What happens when an order being edited gets completed/cancelled elsewhere mid-edit? → The save attempt is blocked with a clear explanation; no partial or corrupt state results.
- What happens to historical orders referencing menu items that were later renamed/deactivated? → Cards and details show the item name and price exactly as captured at order time.
- What happens just after midnight / across the business-day boundary? → Orders belong to the day they were created; the new day starts an empty queue.
- What happens when a single order contains many distinct items? → The card summarizes sensibly and the details view lists everything without breaking layout.
- What happens when several orders share the same customer name? → Search lists all of them; order number/time distinguishes them.

## Requirements _(mandatory)_

### Functional Requirements

- **FR-001**: The system MUST remove the Kitchen entry from the main navigation and remove every Kitchen control/option from the POS screen, while retaining underlying order-lifecycle functionality used elsewhere.
- **FR-002**: The system MUST provide an **Orders** navigation entry where users previously accessed Kitchen, subject to existing role-based access rules.
- **FR-003**: The Orders page MUST list all orders created during the current business day regardless of status (pending, preparing, completed, cancelled).
- **FR-004**: Each order card MUST display: order number; order date; order time; customer/table information when available; ordered items with per-item quantity; total amount; and current status.
- **FR-005**: The Orders page MUST show summary counts at the top: Total Orders Today, Pending, Preparing, Completed, Cancelled.
- **FR-006**: Summary counts and order statuses MUST update automatically when order statuses change, without requiring a manual page reload.
- **FR-007**: The Orders page MUST provide a prominent search field supporting lookup by order number.
- **FR-008**: Search MUST also match by customer name whenever such information is present on an order (case-insensitive partial match).
- **FR-009**: Search MUST return filtered results quickly enough to be practical at 100–150+ same-day orders (results within ~1 second of typing, without paging through the list).
- **FR-010**: Clicking an order MUST open a complete detail view showing: order number; date and time; customer/table info; complete item list with per-item prices and quantities; subtotal; discounts (with reason when applied); tax; total amount; and current status.
- **FR-011**: The POS screen MUST offer an **Orders** option that opens a searchable list of today's orders and allows selecting one to view its details.
- **FR-012**: Orders in pending or preparing status MUST be editable: users can add items, remove items, and change item quantities.
- **FR-013**: Every content change in the editor MUST recalculate affected amounts (line totals, subtotal, tax, grand total) automatically before saving.
- **FR-014**: Saving edits MUST update the same existing order — the system MUST NOT create a duplicate/new order when saving an edit.
- **FR-015**: Cancelling an order MUST set its status to Cancelled while permanently preserving the order record and its original contents in the day's history; deletion MUST NOT occur.
- **FR-016**: Cancelled orders MUST remain visible in the day's order list with a clearly distinguishable cancelled indication.
- **FR-017**: Completed orders MUST be presented read-only: the system MUST NOT offer content modification for them unless an explicitly authorized existing workflow applies.
- **FR-018**: Historical orders MUST retain the item names and prices as captured at order time, even if the underlying catalog items later change.
- **FR-019**: The system MUST detect stale edits (order modified elsewhere since it was loaded) and reject conflicting saves with a clear message.
- **FR-020**: The Orders UI MUST follow the existing application's visual design language and interaction patterns (consistent look with current screens).
- **FR-021**: The feature MUST NOT alter existing ordering, payment, receipt, reporting, cash-drawer, or inventory behavior; existing order data and relationships MUST be reused rather than duplicated.
- **FR-022**: All significant actions performed through the new pages (view excluded, edit/save, cancel) MUST be recorded in the existing activity audit trail.

### Key Entities _(include if feature involves data)_

- **Order**: A customer's request recorded at a point in time. Identified by a unique order number; carries creation date/time, lifecycle status (pending → preparing → completed, or cancelled), amounts (subtotal, discount with optional reason, tax, grand total), free-text notes, and optional payment records.
- **Order Line Item**: One menu product within an order, storing the item name and unit price as captured at order time, plus quantity and computed line total. Belongs to exactly one Order.
- **Customer/Table Reference**: Optional textual information identifying who the order is for or where it is served (e.g., a table identifier); may be absent.
- **Status**: The order's position in its lifecycle. The four states surfaced by this feature are Pending, Preparing, Completed, and Cancelled; transitions follow the application's existing rules.

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: Staff can locate any specific order among 150+ same-day orders using search within 5 seconds, including typing time.
- **SC-002**: Order status changes made anywhere in the application are reflected in the Orders page cards and summary counts within 2 seconds, without manual refresh.
- **SC-003**: A typical order modification (remove one item, add another, save) completes in under 60 seconds and yields exactly one updated order record — zero duplicates created.
- **SC-004**: 100% of cancelled and completed orders remain retrievable in same-day history with original items, quantities, and amounts intact.
- **SC-005**: Zero functional regressions: all pre-existing ordering, payment, receipt, reporting, cash-drawer, and inventory workflows behave exactly as before the change.
- **SC-006**: Counter staff achieve ≥90% first-attempt success on the core task "find an order and report its status" without training beyond the UI itself.
- **SC-007**: Opening any order's detail view completes within 2 seconds under normal daily data volumes.

## Assumptions

- **Business day** = the local calendar date on which the order was created (orders after midnight belong to the new date). If the restaurant later defines a different operating-day cutoff, this default can be revisited.
- Status vocabulary maps onto the application's existing order lifecycle: "Pending" = not yet confirmed/in progress; "Preparing" = confirmed and being fulfilled (including ready-to-serve stages); "Completed" = fully finished/finalized; "Cancelled" = voided but retained. No backend lifecycle rules change.
- Existing role-based access permissions continue to govern who sees the Orders page and which actions are available; no new permission model is introduced.
- Where customer name/table information is not captured on an order, related UI elements degrade gracefully (hidden or shown as "—") and search simply doesn't match on absent data.
- Completed-order immutability follows the stricter interpretation: no content editing path is exposed, since no authorized post-completion editing workflow exists today.
