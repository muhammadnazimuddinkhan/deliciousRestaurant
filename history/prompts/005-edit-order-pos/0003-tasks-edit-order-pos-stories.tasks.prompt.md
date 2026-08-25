---
id: 0003
title: tasks edit order pos stories
stage: tasks
date: 2026-08-25
surface: opencode-cli
model: ox-alpha
feature: 005-edit-order-pos
branch: 005-edit-order-pos
user: M.RAHEEM
command: /sp.tasks
labels: [tasks, pos, orders, editing, tdd]
links:
  spec: specs/005-edit-order-pos/spec.md
  plan: specs/005-edit-order-pos/plan.md
  ticket:
  adr:
  pr:
files:
  - path: specs/005-edit-order-pos/tasks.md
    action: created
tests:
  - status: not-run
    note: task-generation phase only; test tasks defined for execution during implementation
---

## Prompt

(No additional user input — `/sp.tasks` invoked with empty arguments; executes the task-generation workflow against `specs/005-edit-order-pos/` design documents on branch `005-edit-order-pos`.)

Run check-prerequisites.sh --json, load plan.md + spec.md (+ data-model.md, contracts/, research.md, quickstart.md), generate tasks.md organized by user story in strict checklist format (`- [ ] [ID] [P?] [Story] Description with file path`), one phase per user story in priority order with tests-first tasks (tests explicitly requested by the feature description), dependency graph, parallel examples per story, and MVP strategy; then report counts and validate format.

## Response snapshot

check-prerequisites.sh returned FEATURE_DIR `specs/005-edit-order-pos` with all docs available. Generated `specs/005-edit-order-pos/tasks.md` with 27 tasks across 8 phases:

- Phase 1 Setup: T001 baseline gate.
- Phase 2 Foundational: T002 failing unit tests + T003 pure helpers `src/renderer/lib/posEditSession.ts` (buildSnapshot/isDirty/diffForRestore).
- Phase 3 US1 Open-in-POS (P1, MVP): T004 E2E create (fail-first), T005 posEditRequest handoff singleton, T006 OrdersView Open/Edit routing ∥ T007 OrderPickerModal routing, T008 PosView consume+banner+session load, T009 lockstep update of tests/e2e/orders-page.e2e.spec.ts.
- Phase 4 US2 Modify & save-in-place (P1, MVP): T010 integration contract pinning, T011 expectedUpdatedAt staleness threading + stale-reload UI, T012 customer/table inputs, T013 role-gated discounts, T014 Done action, T015 E2E extend (no-duplicate verification).
- Phase 5 US3 Discard safely (P2): T016 integration restore-cycle, T017 Discard via diffForRestore replay, T018 unsaved-changes guard, T019 E2E extend.
- Phase 6 US4 Cancel w/ confirmation (P2): T020 Cancel action + ConfirmDialog, T021 E2E extend.
- Phase 7 US5 Pay against edited order + freshness (P3): T022 Pay buttons for CONFIRMED sessions through CheckoutModal, T023 OrdersView visibility refetch, T024 E2E pay journey.
- Phase 8 Polish: T025 full gate npm test && lint, T026 quickstart manual QA steps 1–10, T027 cleanup.

All tasks carry exact file paths and data-testids where UI is introduced. Fixed one format deviation (T016 relabeled to strict `[US3]`). Constraints encoded as Notes: zero server/electron/prisma changes, no client-side money math, no new IPC channels, lockstep-only test updates.

Counts: 27 total — Setup 1 · Foundational 2 · US1 6 · US2 6 · US3 4 · US4 2 · US5 3 · Polish 3. Parallel pairs identified: T006∥T007, T010∥(US1 tail), T012∥T013∥T014, T022∥T023. Critical path: T001→T002→T003→T005→T008→T011→T014→T017→T020/T022→T025.

## Outcome

- ✅ Impact: Executable task list ready; every task self-contained with file paths and acceptance anchors from contracts/data-model.
- 🧪 Tests: Tests-first tasks embedded per story (E2E/integration/unit), matching D8 file layout.
- 📁 Files: specs/005-edit-order-pos/tasks.md created.
- 🔁 Next prompts: /sp.implement or begin Phase 1 (T001) then red/green cycles per phase.
- 🧠 Reflection: Story-independence preserved despite shared session shell — foundational helpers isolated so US3's restore logic was unit-tested before any UI existed; US4/US5 kept mutually parallelizable.

## Evaluation notes (flywheel)

- Failure modes observed: initial T016 label violated checklist format ([US2→US3 bridge]); caught and corrected to [US3].
- Graders run and results (PASS/FAIL): format validation PASS (all 27 tasks checkbox+ID+path, story labels only in story phases); completeness PASS (every FR mapped to ≥1 task; every story has independent test criteria).
- Prompt variant (if applicable): N/A
- Next experiment (smallest change to try): implement T001–T003 first and confirm red→green before touching components.
