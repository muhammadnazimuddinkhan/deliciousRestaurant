---
id: 0003
title: orders-management-task-breakdown
stage: tasks
date: 2026-08-25
surface: opencode-cli
model: ox-alpha
feature: 004-orders-management
branch: 004-orders-management
user: M.RAHEEM
command: /sp.tasks
labels: [tasks, user-stories, tdd, parallelization]
links:
  spec: specs/004-orders-management/spec.md
  plan: specs/004-orders-management/plan.md
  ticket:
  adr:
  pr:
files:
  - specs/004-orders-management/tasks.md
tests:
  - none (task-generation phase; no code changes)
---

## Prompt

/sp.tasks — user input empty. Command outline (verbatim essentials):

1. **Setup**: Run `.specify/scripts/bash/check-prerequisites.sh --json` from repo root and parse FEATURE_DIR and AVAILABLE_DOCS.
2. **Load design documents**: Required plan.md + spec.md; optional data-model.md, contracts/, research.md, quickstart.md (all present for this feature).
3. **Execute task generation workflow**: extract tech stack/structure from plan.md; user stories with priorities from spec.md; entities→stories; endpoints→stories; decisions→setup tasks; organize by user story; dependency graph; parallel examples; completeness validation.
4. **Generate tasks.md** using `.specify/templates/tasks-template.md` structure: Phase 1 Setup; Phase 2 Foundational; Phase 3+ one phase per user story in priority order (each with goal, independent test criteria, tests-first if requested, implementation); Final Polish phase; strict checklist format `- [ ] [TaskID] [P?] [Story?] Description with file path`; Dependencies section; Parallel execution examples; Implementation strategy.

Key rules: Tasks MUST be organized by user story for independent implementation/testing. Tests optional — only when explicitly requested (this spec mandates automated verification §13 + SC-001…007, so included). Every task strictly `- [ ] T### [P?] [USx?] Description with file path`. As the main request completes, create and complete a PHR for stage `tasks`.

## Response snapshot

check-prerequisites.sh → FEATURE_DIR specs/004-orders-management, AVAILABLE_DOCS: research.md, data-model.md, contracts/, quickstart.md (+ plan.md, spec.md).

Generated `specs/004-orders-management/tasks.md`: 9 phases / 42 tasks mapped to the six spec stories:

- Phase 1 Setup: T001 baseline record (acceptance-report.md seeded).
- Phase 2 Foundational (blocks all): schema columns T002 → bootstrap v2→v3 T003; failing unit tests T004 → lib/orderStatus.ts core T005; failing day-list integration tests T006 → listTodayOrders T007 → registry T008.
- Phase 3 US1 queue+live-summary+kitchen-removal (P1, MVP): failing e2e T009 (replaces kitchen-board spec) → OrdersView T010 → App nav rewiring T011 → KitchenView deletion T012 ∥ POS copy de-kitchen T013 → advance control T014 → shell-launch lockstep T015.
- Phase 4 US2 search (P1): failing matchesSearch unit cases T016 → impl T017 → SearchField UI T018 → e2e T019.
- Phase 5 US3 details (P2): OrderDetailModal read-only T020 → card-click wiring T021 → e2e T022.
- Phase 6 US4 edit-from-POS (P2): failing editing-matrix rewrite T023 → orders.test.ts lockstep T024 → guard widening+expectedUpdatedAt T025 → setQuantity T026 → setCustomerInfo T027 → registry T028 ∥ canEdit/nextStepOf helpers T029 → editor mode T030 → OrderPickerModal T031 → POS Orders button T032 → edit-journey e2e T033.
- Phase 7 US5 cancel-preserved (P3): cancel audit T034 → Cancel affordance T035 ∥ preservation assertions T036 → cancel e2e T037.
- Phase 8 US6 completed-read-only (P3): UI enforcement T038 ∥ terminal-state rejection assertions T039 → read-only e2e T040.
- Phase 9 Polish: quickstart QA + npm test/lint/build into acceptance-report T041; spec §13 checklist sweep T042.

Format validation via Grep tool: all 42 lines match `^- \[ \] T\d{3}( \[P\])?( \[US[1-6]\])? .+`; story labels appear only on story-phase tasks (T009–T040); setup/foundational/polish unlabeled. Test-first ordering enforced inside every story; only two documented lockstep test edits permitted (T015, T024).

## Outcome

- ✅ Impact: Executable 42-task breakdown ready for red/green turns; no code touched.
- 🧪 Tests: N/A this phase; 12 of 42 tasks are test-authoring tasks positioned before their implementations.
- 📁 Files: specs/004-orders-management/tasks.md (new) + this PHR.
- 🔁 Next prompts: /sp.tasks done → begin implementation (red → green) starting Phase 1/2.
- 🧠 Reflection: Story independence preserved by hosting shared UI in foundational lib + earliest-story components (OrdersView US1, detail modal US3) while backend additions stay inside each owning story's phase; the single riskiest change (editing-guard widening) is isolated to US4's backend chain with its lockstep pin called out at T024.

## Evaluation notes (flywheel)

- Failure modes observed: PowerShell→WSL backslash mangling corrupted `grep -E "\[ \]"` invocations via bash -c (false-zero counts); switched to the Grep tool for validation — reliable.
- Graders run and results (PASS/FAIL): format-compliance grep PASS (42/42); label-placement rule PASS (no story labels outside story phases).
- Prompt variant (if applicable): n/a
- Next experiment (smallest change to try): n/a
