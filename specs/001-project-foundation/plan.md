# Implementation Plan: Project Foundation & Discovery

**Branch**: `001-project-foundation` | **Date**: 2026-08-23 | **Spec**: [spec.md](./spec.md)
**Input**: Feature specification from `specs/001-project-foundation/spec.md`

## Summary

Stand up the runnable application foundation for Delicious Restaurant: a secure desktop shell with full lifecycle, automatic first-run local database initialization, an internal service layer reachable end-to-end from the UI, configuration + structured logging + friendly error handling, and a one-command quality gate (tests, lint, build). This delivers Constitution Phases 0-1.

## Technical Context

**Language/Version**: TypeScript 5.x on Node.js 20 LTS
**Primary Dependencies**: Electron (desktop shell), React (renderer UI), Express (internal service/API layer), Prisma (data access), SQLite (embedded storage), Vite (bundler/dev server)
**Storage**: SQLite via Prisma-managed schema and migrations
**Testing**: Vitest (unit/integration) + Playwright (Electron E2E smoke; introduced in this phase)
**Target Platform**: Windows 10/11 x64 desktop
**Project Type**: Desktop app - Electron main process + web-tech renderer + embedded backend services
**Performance Goals**: Cold start to interactive window <= 10s; health check <= 2s
**Constraints**: Fully offline/local operation; single workstation; renderer must never touch the database directly
**Scale/Scope**: Foundation only - no business features (menu/POS arrive in later phases)

## Constitution Check

_GATE: Must pass before Phase 0 research. Re-check after Phase 1 design._

| Gate | Principle                             | Status | Notes                                                                 |
| ---- | ------------------------------------- | ------ | --------------------------------------------------------------------- |
| A    | Specification Before Implementation   | PASS   | spec.md complete, zero NEEDS CLARIFICATION                            |
| B    | Existing Project First / Architecture | PASS   | Repo empty; layering per constitution sections 4-5 adopted            |
| C    | No Fake Implementation                | PASS   | Real DB init, real logging, real build - no mocks in production paths |
| D    | Testing                               | PASS   | FR-012 mandates story-level tests; suite wired in US5                 |
| E    | Build/Lint/Launch                     | PASS   | SC-006 reproducible commands required                                 |
| F    | Documentation                         | PASS   | research/data-model/quickstart authored with this plan                |
| G    | Acceptance criteria                   | PASS   | SC-001..006 measurable                                                |

## Project Structure

### Documentation (this feature)

```text
specs/001-project-foundation/
├── plan.md              # This file
├── research.md          # Stack decisions and alternatives
├── data-model.md        # Foundation entities
├── quickstart.md        # Dev setup + smoke scenarios
└── tasks.md             # Phase 2 output (/sp.tasks)
```

### Source Code (repository root)

```text
electron/                 # Main process
├── main.ts               # App lifecycle, window management, single instance
└── preload.ts            # Secure contextBridge IPC exposure only

src/renderer/             # React UI
├── App.tsx               # Shell: header, nav placeholder, status area
└── components/

server/                   # Internal service layer (Express)
├── app.ts                # Express bootstrap mounted inside Electron main
├── routes/health.ts      # GET /health -> store connectivity probe
└── lib/logger.ts         # Structured logger (severity-tagged, no secrets)

prisma/
├── schema.prisma         # Setting, LogEntry models
└── migrations/           # Baseline migration applied on first run

tests/
├── unit/                 # Vitest
├── integration/          # Vitest (service + DB)
└── e2e/                  # Playwright Electron smoke
```

**Structure Decision**: Electron-first layout above. Renderer communicates exclusively through the preload-exposed typed IPC bridge to main-process services; Express provides the internal service boundary so business modules stay UI-independent and testable, per constitution section 4.

## Complexity Tracking

> No constitution violations. Table intentionally empty.

| Violation | Why Needed | Simpler Alternative Rejected Because |
| --------- | ---------- | ------------------------------------ |
| N/A       | N/A        | N/A                                  |
