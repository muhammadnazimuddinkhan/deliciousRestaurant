---
description: "Task list for Project Foundation & Discovery"
---

# Tasks: Project Foundation & Discovery

**Input**: Design documents from `specs/001-project-foundation/`
**Prerequisites**: plan.md (required), spec.md (required), research.md, data-model.md, quickstart.md
**Tests**: MANDATORY per constitution sections 13-14 and FR-012 - every story includes tests written before implementation.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Owning user story (US1-US5)
- Exact file paths included in every description

## Path Conventions

Electron desktop layout per plan.md: `electron/` main+preload, `src/renderer/` React UI, `server/` Express services, `prisma/` schema+migrations, `tests/{unit,integration,e2e}`.

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Project skeleton and tooling

- [x] T001 Create repository directory structure (electron/, src/renderer/, server/, prisma/, tests/unit|integration|e2e) with placeholder .gitkeep files
- [x] T002 Initialize package.json and tsconfig.json with TypeScript 5 + Node 20 target; add scripts dev/test/lint/build per quickstart.md
- [x] T003 [P] Install and configure dependencies: electron, react, react-dom, express, prisma, @prisma/client, vite, vitest, @playwright/test, eslint, prettier in package.json
- [x] T004 [P] Configure ESLint + Prettier (.eslintrc.cjs, .prettierrc) enforcing no-console and strict TS rules
- [x] T005 [P] Configure Vite for Electron renderer (vite.config.ts) and Vitest (vitest.config.ts) with path aliases matching plan.md layout

**Checkpoint**: `npm install` succeeds; lint runs clean on empty tree.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Core infrastructure ALL stories depend on. No story work before this completes.

- [x] T006 Implement Electron main entry with secure defaults (contextIsolation: true, nodeIntegration: false) and app single-instance lock in electron/main.ts (FR-003)
- [x] T007 Implement typed contextBridge preload exposing only whitelisted channels in electron/preload.ts (constitution section 5)
- [x] T008 Implement Express bootstrap mounted in main process with JSON error middleware shell in server/app.ts
- [x] T009 [P] Implement structured logger writing timestamped severity-tagged entries to LogEntry store with secret redaction filter in server/lib/logger.ts (FR-009)
- [x] T010 Define baseline Prisma schema (ApplicationSetting, LogEntry per data-model.md) plus init-marker table in prisma/schema.prisma
- [x] T011 Wire startup sequence orchestration (config load -> logger init -> DB ensure -> window create) with lifecycle logging in electron/main.ts (FR-002 graceful close, FR-014 layering)

**Checkpoint**: App launches to blank window via `npm run dev`; logger writes entries; foundation ready for stories.

---

## Phase 3: User Story 1 - Launch Application to Operational Main Window (Priority: P1)

**Goal**: Operator launches the app and gets a responsive, closable shell window.

**Independent Test**: Launch -> window renders shell within 10s -> resize OK -> close leaves no processes.

### Tests for User Story 1 (write FIRST, verify FAIL)

- [x] T012 [P] [US1] E2E smoke test: launch shows visible main window, header/nav/status present, close terminates cleanly in tests/e2e/shell-launch.e2e.spec.ts (SC-001)
- [x] T013 [P] [US1] Unit test: single-instance lock rejects second launch with notice path in tests/unit/single-instance.test.ts (FR-003)

### Implementation for User Story 1

- [x] T014 [US1] Build React shell screen (header bar, navigation placeholder, status area container) in src/renderer/App.tsx and src/renderer/components/
- [x] T015 [US1] Create BrowserWindow with min sizes, menu cleanup, lifecycle event handlers wired to logger in electron/main.ts (depends on T006,T011,T014)
- [x] T016 [US1] Add renderer bootstrap entry (src/renderer/main.tsx) loading App via Vite dev server and production file protocol fallback

**Checkpoint**: US1 acceptance scenarios pass end-to-end.

---

## Phase 4: User Story 2 - First-Run Automatic Data Store Initialization (Priority: P1)

**Goal**: Store self-provisions on first run; relaunch reuses it; interruptions self-heal.

**Independent Test**: Fresh data dir -> launch -> store ready <=60s; relaunch -> reuse without re-init; interrupted marker -> auto-repair.

### Tests for User Story 2 (write FIRST, verify FAIL)

- [x] T017 [P] [US2] Integration test: fresh environment initializes schema and marker row transactionally in tests/integration/db-first-run.test.ts (FR-004, SC-002)
- [x] T018 [P] [US2] Integration test: second run detects existing store, skips migration, preserves data in tests/integration/db-reuse.test.ts (FR-005)
- [x] T019 [P] [US2] Integration test: simulated partial initialization resumes/repairs on next start in tests/integration/db-interrupted.test.ts (FR-006)

### Implementation for User Story 2

- [x] T020 [US2] Implement idempotent migrate-on-startup service with marker-table guard and transactional repair in server/services/db-init.service.ts (depends on T010)
- [x] T021 [US2] Hook db-init service into startup sequence between logger and window creation; log each step outcome in electron/main.ts (depends on T011,T020)
- [x] T022 [US2] Map initialization failures to recovery guidance message surfaced via health channel payload in server/app.ts error middleware (depends on T008,T020)

**Checkpoint**: US2 scenarios pass; data persists across launches.

---

## Phase 5: User Story 3 - End-to-End Connectivity Health Check (Priority: P2)

**Goal**: Visible proof that UI -> services -> store are connected.

**Independent Test**: Healthy system shows operational <=2s; store outage yields specific failure state without crash.

### Tests for User Story 3 (write FIRST, verify FAIL)

- [x] T023 [P] [US3] Integration test: /health returns ok with latency under 2000ms when store reachable in tests/integration/health.test.ts (FR-007, SC-003)
- [x] T024 [P] [US3] Integration test: /health returns specific failure payload when store unreachable/corrupt in tests/integration/health-failure.test.ts

### Implementation for User Story 3

- [x] T025 [US3] Implement GET /health probing store connectivity with measured latency in server/routes/health.ts (depends on T008,T020)
- [x] T026 [US3] Expose health IPC channel through preload whitelist and main-process bridge in electron/preload.ts + electron/main.ts (depends on T007,T025)
- [x] T027 [US3] Render status indicator (operational/failure with guidance) driven by startup + manual re-check in src/renderer/components/status-area (depends on T014,T026)

**Checkpoint**: US3 both scenarios pass; status visible in shell.

---

## Phase 6: User Story 4 - Configuration, Logging Behavior, Friendly Errors (Priority: P2)

**Goal**: Settings drive behavior; logs diagnose; failures stay friendly.

**Independent Test**: Invalid setting falls back to default with warning; induced failure shows friendly message while log holds diagnostics.

### Tests for User Story 4 (write FIRST, verify FAIL)

- [x] T028 [P] [US4] Unit test: config loader applies safe defaults and logs warning on missing/invalid values in tests/unit/config-loader.test.ts (FR-008)
- [x] T029 [P] [US4] Unit test: logger redacts secret-shaped keys and never writes them in tests/unit/logger-redaction.test.ts (FR-009, SC-005)
- [x] T030 [P] [US4] Integration test: expected error maps to friendly user message + detailed log entry in tests/integration/error-handling.test.ts (FR-010)

### Implementation for User Story 4

- [x] T031 [US4] Implement ApplicationSetting-backed config loader with schema validation and documented defaults in server/services/config.service.ts (depends on T010,T020)
- [x] T032 [US4] Implement error taxonomy (expected vs unexpected) mapping to user messages + log severities in server/lib/errors.ts consumed by server/app.ts middleware (depends on T008,T031)
- [x] T033 [US4] Surface friendly in-app notification component consuming error payloads in src/renderer/components/notifications (depends on T027,T032)

**Checkpoint**: US4 scenarios pass; behavior configurable via settings.

---

## Phase 7: User Story 5 - One-Command Quality Gate (Priority: P2)

**Goal**: Tests + lint + build reproducible from clean checkout.

**Independent Test**: Run npm test / lint / build from fresh clone - all green; artifact launches.

### Tests for User Story 5 (write FIRST, verify FAIL)

- [x] T034 [P] [US5] Verify suite executes via single command with pass gate in tests/e2e/quality-gate.e2e.spec.ts wrapper (FR-011, SC-004)

### Implementation for User Story 5

- [x] T035 [US5] Finalize package.json script graph (test = vitest run + playwright test; build = vite build + electron-builder config) so commands match quickstart.md exactly (FR-013, SC-006)
- [x] T036 [US5] Add minimal electron-builder configuration producing a launchable unpacked Windows artifact in electron-builder.yml

**Checkpoint**: Constitution Phase 1 gate satisfied end-to-end.

---

## Phase 8: Polish & Cross-Cutting Concerns

**Purpose**: Documentation and handoff readiness

- [x] T037 [P] Write developer README (setup, commands, architecture map) at repo root README.md referencing quickstart.md
- [x] T038 [P] Document log locations, severity meanings, and troubleshooting steps in docs/troubleshooting.md
- [x] T039 Run full regression: npm test && npm run lint && npm run build && manual quickstart.md smoke list; record results

---

## Dependencies & Execution Order

### Phase Dependencies

- Setup (Phase 1) -> Foundational (Phase 2) BLOCKS all stories
- US1 (Phase 3) depends only on Foundational
- US2 (Phase 4) after Foundational; US3 needs US2 store; US4 needs US3 status surface for notifications; US5 last (validates everything)

### Story Order

US1 (P1) -> US2 (P1) -> US3 (P2) -> US4 (P2) -> US5 (P2) -> Polish

### Within Each Story

Tests first (FAIL) -> models/services -> integration points -> checkpoint validation

### Parallel Opportunities

- All [P] test tasks across phases once their phase opens
- T003-T005 in Setup; T009 in Foundational; renderer components vs service files across stories where paths differ

---

## Implementation Strategy

### MVP First

Complete Phases 1-3 (Setup + Foundational + US1) -> demonstrable launching shell. STOP and validate.

### Incremental Delivery

Add US2 (persistence) -> US3 (proof of life) -> US4 (operability) -> US5 (gate). Each checkpoint is independently demoable.

---

## Notes

- Every task keeps business logic out of the renderer (FR-014).
- No fake implementations: real migrations, real logging, real builds only (Principle IV).
- Commit after each checkpoint.
