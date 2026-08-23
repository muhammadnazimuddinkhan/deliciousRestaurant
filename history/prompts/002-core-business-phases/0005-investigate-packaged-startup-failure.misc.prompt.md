---
id: 0005
title: Investigate packaged startup failure
stage: misc
date: 2026-08-23
surface: agent
model: x-preview-f-free
feature: 002-core-business-phases
branch: 002-core-business-phases
user: M.RAHEEM
command: (failure investigation directive)
labels: [clean-machine-failure, root-cause, prisma, packaging, no-fix]
links:
  spec: specs/002-core-business-phases/spec.md
  ticket: null
  adr: null
  pr: null
files:
  - specs/002-core-business-phases/acceptance-report.md (status reverted to FAILED/REOPENED)
tests:
  - local repro of release/win-unpacked launch (alive-with-dialog signature, no userdata created)
---

## Prompt

Clean-machine verification FAILED in Windows Sandbox: install OK, launch raises "A JavaScript error occurred in the main process". Directives: do not mark PASS, do not start ADR, no acceptance commit; identify exact main-process startup error and root cause; no speculative fix.

## Response snapshot

Acceptance report reverted to REOPENED. Reproduced locally with release/win-unpacked (same payload as installer): process alive at 9s with no userdata dir - identical blocked-on-error-dialog signature; %APPDATA% never created proves crash precedes bootstrap. Static evidence: app.asar (14.7MB) contains ZERO .prisma paths and ZERO .node/.dll files; no app.asar.unpacked exists. node_modules/@prisma/client/index.js line 3 requires '.prisma/client/default'; generated folder (with 18.37MB query_engine-windows.dll.node) exists only in repo node_modules and was pruned by electron-builder's production-dep walk because @prisma/client does not declare it.

ROOT CAUSE: packaged main.js throws `Error: Cannot find module '.prisma/client/default'` at require time -> Electron default JS-error dialog, pre-bootstrap.
LATENT DEFECT #2: even with .prisma included, the native engine cannot dlopen from inside asar - requires asarUnpack targeting **/*.node (+ .prisma subtree).
Why dev/e2e passed: repo node_modules resolves .prisma on disk.

## Outcome

- Impact: Phase 11 reopened; fix direction identified but NOT applied per directive
- Tests: none run (investigation only)
- Files: acceptance-report.md edit + this PHR
- Next prompts: user-approved remediation (asarUnpack + include .prisma + rebuild + re-verify), then re-run clean-machine test
- Reflection: local win-unpacked run reproduced sandbox failure signature - no sandbox-specific GPU/VCRT factor involved

## Evaluation notes (flywheel)

- Failure modes observed: stderr empty under GUI detach - relied on filesystem state (missing userdata) + asar listing instead
- Graders run and results: asar grep counts (0 .node, 0 .prisma) cited as proof
- Prompt variant: n/a
- Next experiment: add asarUnpack ['**/\*.node'] + files node_modules/.prisma/** , rebuild, relaunch unpacked locally before sandbox retry
