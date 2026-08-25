---
id: 0004
title: implement edit order pos sessions
stage: green
date: 2026-08-25
surface: opencode-cli
model: ox-alpha
feature: 005-edit-order-pos
branch: 005-edit-order-pos
user: M.RAHEEM
command: /sp.implement
labels: [implementation, tdd, pos, orders, renderer-only]
links:
  spec: specs/005-edit-order-pos/spec.md
  plan: specs/005-edit-order-pos/plan.md
  tasks: specs/005-edit-order-pos/tasks.md
  ticket:
  adr:
  pr:
files:
  - path: src/renderer/lib/posEditSession.ts
    action: created
  - path: src/renderer/lib/posEditRequest.ts
    action: created
  - path: src/renderer/components/PosView.tsx
    action: modified
  - path: src/renderer/components/OrdersView.tsx
    action: modified
  - path: src/renderer/components/App.tsx
    action: modified
  - path: src/renderer/components/ui/Badge.tsx
    action: modified
  - path: src/renderer/components/OrderDetailModal.tsx
    action: rewritten-read-only
  - path: tests/unit/pos-edit-session.test.ts
    action: created
  - path: tests/integration/order-edit-session.test.ts
    action: created
  - path: tests/e2e/pos-edit-existing-order.e2e.spec.ts
    action: created
  - path: tests/e2e/orders-page.e2e.spec.ts
    action: lockstep-updated
  - path: specs/005-edit-order-pos/tasks.md
    action: all-27-tasks-marked-done
tests:
  - path: npx vitest run
    status: pass
    note: 128 unit+integration (19 new helper tests, 5 session integration)
  - path: npx playwright test
    status: pass
    note: 29/29 E2E incl. 7 new feature scenarios
  - path: npm run lint
    status: pass

---

## Prompt

(No additional user input — `/sp.implement` invoked with empty arguments; executes specs/005-edit-order-pos/tasks.md T001–T027 phase-by-phase with tests-first ordering per the /sp.implement workflow.)

## Response snapshot

Executed all 27 tasks across 8 phases on branch 005-edit-order-pos. Zero changes under server/, electron/, prisma/ — constraint held throughout.

Implementation summary:
- Phase 2 Foundational: posEditSession.ts pure helpers (buildSnapshot/isDirty/diffForRestore) TDD'd via 19 unit tests; restore algorithm = reverse-greedy whole-line removal + boundary setQuantity + top-up addItem + setCustomerInfo revert.
- Phase 3 US1: posEditRequest.ts handoff singleton (+ POS_EDIT_REQUEST_EVENT for same-view picker path); OrdersView Open/Edit button + card-click routing editable→POS vs finalized→modal, gated to POS-capable roles; OrderPickerModal routing done in PosView's onSelect callback (picker component itself unchanged); PosView mount-effect + event-listener consumption → order.get → edit session with "Editing order #N" badge (Badge gained optional testId prop); App clears stale handoff on logout.
- Phase 4 US2: expectedUpdatedAt threaded through add/removeLine/removeLines/applyDiscount/clearCart; stale-session banner w/ Reload|Exit on "modified elsewhere"; customer/table inputs prefilled + save-details; discount gating unchanged (already role-correct); Done action ends session.
- Phase 5 US3: Discard changes replays diffForRestore ops through existing RPCs then resets; nav-guard registry (registerNavGuard/requestNavigation/allowNextNavigation) added to posEditRequest so tab-switches and Open/Edit from Orders confirm before clobbering a dirty session; leave-confirm RESTORES (write-through means "unsaved" edits already persisted).
- Phase 6 US4: Cancel order button + ConfirmDialog (Keep editing | Cancel order) → order.cancel → status-only cancellation.
- Phase 7 US5: Pay Cash/Card enabled for CONFIRMED sessions through existing CheckoutModal; OrdersView visibilitychange/focus immediate refetch atop the 2 s poll.
- Phase 8 Polish: full gate npm test green (128 vitest + 29 playwright); OrderDetailModal stripped to pure read-only viewer (editor code was unreachable after rerouting; only readonly-note/detail-editor-count-0 assertions existed); package-lock line-ending churn reverted.

Notable fixes during implementation: Badge testId prop passthrough; strict-mode nav locator (sidebar vs POS toolbar "Orders"); POS stepper removes whole physical lines → seed two ×1 lines in lockstep test; abandon-flow must restore not merely exit; two integration test-authoring bugs (snapshot shape, explicit null to setCustomerInfo).

Verification: npx vitest run → 128 passed; npx playwright test → 29 passed (incl. 7 new scenarios covering every acceptance criterion); npm run lint clean; tsc --noEmit clean. tasks.md: all tasks [X].

## Outcome

- ✅ Impact: Feature complete — Orders→search→Open/Edit loads into current sale screen; edits update the same order in place; discard provably restores; cancel is status-only with confirmation; payment settles the same order; orders list refreshes immediately. No new windows/dialogs as edit surfaces; zero backend/schema/preload changes.
- 🧪 Tests: 128 Vitest (unit+integration) PASS · 29 Playwright E2E PASS · lint/typecheck clean.
- 📁 Files: 2 new lib modules, 5 modified renderer files, 1 modal rewritten read-only, 3 new test files, 1 E2E updated in lockstep, tasks.md fully checked off.
- 🔁 Next prompts: /sp.analyze or review/commit; human residue = physical two-terminal drill (logically covered by stale-guard tests).
- 🧠 Reflection: Write-through persistence shaped the hardest calls — "Save" became session-close and both discard paths must replay inverse ops; catching that in E2E (114000 leak) validated the snapshot design.

## Evaluation notes (flywheel)

- Failure modes observed: passing data-testid prop to Badge without prop support; assuming client-side staging ("unsaved") when persistence is per-op; Playwright strict-mode duplicate button names.
- Graders run and results (PASS/FAIL): npm test PASS (157 assertions across suites); lint PASS; checklist requirements.md still PASS.
- Prompt variant (if applicable): N/A
- Next experiment (smallest change to try): consider extracting cart-pane edit-session JSX into a child component if PosView grows further.
