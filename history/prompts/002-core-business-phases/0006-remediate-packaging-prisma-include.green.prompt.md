---
id: 0006
title: Remediate packaging prisma include
stage: green
date: 2026-08-23
surface: agent
model: x-preview-f-free
feature: 002-core-business-phases
branch: 002-core-business-phases
user: M.RAHEEM
command: (approved packaging remediation)
labels: [packaging, remediation, prisma, asar, verification]
links:
  spec: specs/002-core-business-phases/spec.md
  ticket: null
  adr: null
  pr: null
files:
  - electron-builder.yml (asar:false, afterPack hook, .prisma files entry)
  - scripts/after-pack-prisma.js (new packaging hook)
  - tests/integration/backup.test.ts (unused import lint fix only)
tests:
  - Vitest 15 files PASS / Playwright 4 PASS post-rebuild
  - local packaged launch: JS-error dialog ELIMINATED; second defect surfaced
---

## Prompt

APPROVED targeted packaging remediation only: include .prisma generated client, unpack **/*.node from ASAR, no architecture/logic changes, no ADR, no commit. Verification sequence steps 1-11 then STOP before clean-machine claims.

## Response snapshot

Config-glob route proved inert on builder 24.13.3 (dependency collector ignores explicit node_modules globs for dot-dirs; 672-entry asar unchanged across attempts). Implemented deterministic afterPack hook copying node_modules/.prisma/client (12 regular files, symlink skipped) into packaged tree; set asar:false so Node resolution + dlopen operate on real paths. Result: original "A JavaScript error occurred" dialog ELIMINATED; app now boots to whenReady->bootstrap and surfaces OUR fatal dialog "The application failed to start." SECOND ROOT CAUSE identified via UIA text extraction: resolveDataDir() requires APP_DATA_DIR which dev/e2e always set but production launch never provides - main.ts never passes app.getPath("userData"). One-line-class application fix required but OUT OF APPROVED SCOPE -> reported, not applied. Gates re-run: tests 47+4 PASS, prettier/eslint clean (one unused-import fix in test), tsc+vite build PASS, installer regenerated 88.2MB.

## Outcome

- Impact: defect #1 closed with artifact evidence; defect #2 root-caused awaiting scope approval
- Tests: full suite green; lint clean; build clean
- Files: electron-builder.yml, scripts/after-pack-prisma.js, backup.test.ts import trim
- Next prompts: approval to wire dataDir = app.getPath(userData) (single-line main.ts change + rpc dispatch arg), rebuild, relaunch locally, then user re-runs Windows Sandbox
- Reflection: two independent defects masked each other across environments; UIA extraction beat silent stderr

## Evaluation notes (flywheel)

- Failure modes observed: files glob no-op for dot-dirs; EPERM copying deno symlink; Add-Type type lost between separate PS invocations; TaskDialog DirectUI unreadable via Win32 text APIs
- Graders run and results: asar/dir listings cited; UIA dump captured exact fatal message
- Prompt variant: n/a
- Next experiment: apply approved one-liner and repeat launch matrix
