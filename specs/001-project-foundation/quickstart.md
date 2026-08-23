# Quickstart: Project Foundation

**Date**: 2026-08-23 | **Feature**: 001-project-foundation

## Prerequisites

- Node.js 20 LTS, npm 10+
- Windows 10/11 (WSL bash available for repo scripts)

## Setup & Run

```powershell
npm install
npm run dev        # launches Electron shell with hot-reloading renderer
```

## Quality Gate (one command each)

```powershell
npm test           # unit + integration + e2e smoke suite  (FR-011)
npm run lint       # ESLint + Prettier check               (FR-013)
npm run build      # production build; artifact launches   (FR-013)
```

## Manual Smoke Scenarios (map to stories)

1. **US1**: `npm run dev` -> window appears <=10s with header/nav/status area; resize OK; close leaves no processes.
2. **US2**: delete local data folder -> launch -> store auto-created <=60s; relaunch -> reuse, no re-init.
3. **US3**: status area shows "operational" <=2s after launch; rename store file -> relaunch -> specific failure state shown, app stable.
4. **US4**: edit config to invalid log level -> launch -> defaults applied + warning logged; induce error -> friendly dialog + detailed log entry, no secrets.
5. **US5**: from clean checkout run the three commands above - all green.

## Exit Criteria (Constitution Phase 1 gate)

App starts, renderer loads, backend works, database works, basic suite passes, build passes.
