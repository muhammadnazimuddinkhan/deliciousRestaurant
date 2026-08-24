---
id: 0003
title: pos-ui-redesign-task-breakdown
stage: tasks
date: 2026-08-24
surface: opencode-cli
model: ox-alpha (x-preview-f-free)
feature: 003-pos-ui-redesign
branch: 003-pos-ui-redesign
user: M.RAHEEM
command: /sp.tasks
labels: [tasks, breakdown, user-stories, parallelization]
links:
  spec: specs/003-pos-ui-redesign/spec.md
  ticket:
  adr:
  pr:
files:
  - specs/003-pos-ui-redesign/tasks.md
tests:
  - planned-in-tasks (T005, T011, T017, T021, T022, T032, T036, T041, T031 + gates T056)
---

## Prompt

```text
(sp.tasks — user input empty; workflow instructions only)

1. Setup: Run `.specify/scripts/bash/check-prerequisites.sh --json` from repo root and parse FEATURE_DIR and AVAILABLE_DOCS. All paths absolute.
2. Load design documents from FEATURE_DIR — required: plan.md, spec.md; optional: data-model.md, contracts/, research.md, quickstart.md.
3. Execute task generation workflow: extract tech stack/structure from plan.md; extract prioritized user stories from spec.md; map entities (data-model.md) and endpoints (contracts/) to stories; extract decisions (research.md) into setup tasks; generate tasks organized by user story with dependency graph, parallel examples per story, completeness validation.
4. Generate tasks.md using `.specify/templates/tasks-template.md` structure: Phase 1 Setup; Phase 2 Foundational (blocking prerequisites); Phase 3+ one phase per user story in priority order, each with goal, independent test criteria, tests-first tasks, implementation tasks; final Polish phase; strict checklist format `- [ ] [TaskID] [P?] [Story?] Description with file path`; Dependencies section; parallel execution examples; Implementation Strategy (MVP first).
5. Report path, total task count, per-story counts, parallel opportunities, independent test criteria per story, suggested MVP scope, format validation.

Task rules: tests only if requested (spec FR-037/038 request them → included); every task checkbox+ID+optional [P]+[Story for story phases]+exact file path; stories independently testable.

(Also per global instructions) Create PHR via create-phr.sh --stage tasks, fill placeholders embedding full PROMPT_TEXT verbatim and concise RESPONSE_TEXT; validate; report ID + path + stage + title.
```

## Response snapshot

`specs/003-pos-ui-redesign/tasks.md` generated — 57 checklist-formatted tasks across 10 phases.

- **Phase mapping**: P1 Setup (T001–T002) → P2 Foundational (T003–T010: tokens/base CSS, failing currency unit test T005 → formatter T006 as sole money-formatting site, UI primitives, E2E helper extraction) → US1 POS MVP (T011–T016) → US2 Checkout (T017–T020) → US3 Receipts incl. all backend additions settings.service/RPCs/print.ts/IPC (T021–T031) → US4 Shell (T032–T035) → US5 Dashboard incl. recentOrders RPC (T036–T040) → US6 Kitchen (T041–T043) → US7 six management screens (T044–T049) → Polish incl. legacy-CSS removal, currency-scan tool, a11y/perf/resolution QA, full gates, manual QA + acceptance-report.md (T050–T057).
- **Tests-first ordering** inside every story per template rule; spec mandates tests so none omitted.
- **Conflict table** documents the four mandatory sequencings (PosView.tsx US1→US2; App.tsx US4→US5; rpc/index.ts T024→T038; pos-order e2e T011→T017); everything else [P]-parallelizable.
- **Contracts mapped**: `receipt:print`+settings RPCs→US3; `report.recentOrders`→US5 — backend work lives inside serving story.
- **Independent test criteria** captured per phase goal block (e.g., US3: preview ≤2s, cashier-first job order, offline-printer recovery, Close/Skip reset).
- **MVP scope**: US1 alone after Phases 1–2 (demoable modern PKR POS in legacy chrome, zero backend risk).
- Format validation: ALL 57 tasks follow `- [ ] Txxx [P?] [USx?] Description with file path`; no sample/template residue remains.
- PHR: this record (`0003`, stage tasks).

## Outcome

- ✅ Impact: Task breakdown complete; implementation ready to start via /sp.implement or manual execution of T001+
- 🧪 Tests: 9 dedicated test tasks placed fail-first within their stories; existing suites frozen per FR-037
- 📁 Files: specs/003-pos-ui-redesign/tasks.md (new), this PHR
- 🔁 Next prompts: `/sp.implement` (or begin Phase 1 directly)
- 🧠 Reflection: Only real sequencing constraint is PosView.tsx shared by US1–US3 — encoded explicitly so parallel agents don't collide
- Failure modes observed: none; prerequisites script returned full doc set
- Graders run and results (PASS/FAIL): checklist-format validation PASS (57/57 conform)
- Prompt variant (if applicable): n/a
- Next experiment (smallest change to try): execute Phase 1 (T001–T002)
