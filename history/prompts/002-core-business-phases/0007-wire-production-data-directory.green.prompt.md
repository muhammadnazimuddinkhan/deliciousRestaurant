---
id: 0007
title: Wire production data directory
stage: green
date: 2026-08-23
surface: agent
model: x-preview-f-free
feature: 002-core-business-phases
branch: 002-core-business-phases
user: M.RAHEEM
command: (approved data-dir wiring fix)
labels: [data-dir, production-fix, verification, clean-machine-prep]
links:
  spec: specs/002-core-business-phases/spec.md
  ticket: null
  adr: null
  pr: null
files:
  - electron/main.ts (2 call sites -> resolveDataDir(app.getPath("userData")))
  - package.json (productName "Delicious Restaurant" for exact userData path)
tests:
  - Vitest 15 files PASS + Playwright 4 PASS
  - packaged launch: app.db created (144KB), LogEntry=4, ApplicationSetting=3, schemaVersion=2
---

## Prompt

APPROVED minimal production data-directory wiring fix within clean-machine remediation scope. Constraints: only wire app.getPath(userData) into existing resolveDataDir calls; no redesign, no DB/Prisma changes, no unrelated edits, no ADR, no commit; preserve Prisma packaging fix; rebuild, verify win-unpacked, launch locally, confirm fatal error gone + expected %APPDATA% location + bootstrap completes; run tests/lint/build; STOP before any clean-machine PASS claim.

## Response snapshot

Wired both main.ts call sites to resolveDataDir(app.getPath("userData")). Added productName to root package.json so Electron userData resolves to exactly %APPDATA%/Delicious Restaurant (packaged pkg.json confirmed carrying it). Rebuilt: hook copied 12 .prisma files, engine present, NSIS regenerated. Local launch of win-unpacked: window titled "Delicious Restaurant" with Chrome content pane (real renderer), NO fatal TaskDialog (UIA scan), userdata dir created at exact expected path, app.db 144KB containing LogEntry=4 / ApplicationSetting=3 / AppInitMarker.schemaVersion=2 proving full bootstrap chain (connect->ensureSchema->config seed). Gates: tests 51 checks PASS, prettier+eslint clean, build clean.

## Outcome

- Impact: production startup defect closed; artifact ready for Windows Sandbox re-test by user
- Tests: all green post-change
- Files: electron/main.ts, package.json (+ prior approved packaging files)
- Next prompts: user runs installer in Windows Sandbox; acceptance flips to PASS only on their explicit result
- Reflection: productName metadata added because Electron derives userData from package identity; without it path would have been lowercase name - matched user expectation precisely

## Evaluation notes (flywheel)

- Failure modes observed: none this turn; prior turns documented
- Graders run and results: DB row counts cited as bootstrap proof; UIA scan showed zero dialog elements
- Prompt variant: n/a
- Next experiment: n/a
