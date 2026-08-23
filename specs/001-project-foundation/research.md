# Research: Project Foundation & Discovery

**Date**: 2026-08-23 | **Feature**: 001-project-foundation

## D1 - Technology Stack Adoption

**Decision**: Adopt the constitution section-3 expected family: Electron + React + TypeScript + Node.js + Express + Prisma + SQLite + Vite, Vitest/Playwright for tests.

**Rationale**: Repository is empty (verified: only .git/.opencode/.specify/opencode.md), so the ratified constitution is authoritative. POS requires reliable offline local storage (SQLite); desktop delivery on Windows (constitution Phase 10) points to Electron; team-facing UI benefits from React ecosystem maturity.

**Alternatives rejected**: Tauri (smaller binary but Rust toolchain adds unfamiliarity for later phases); WPF/WinForms (no web-tech UI reuse, weaker cross-platform optionality); PostgreSQL/MySQL (server dependency contradicts offline-first single-workstation constraint).

## D2 - Internal API Layer Shape

**Decision**: Express runs embedded inside the Electron main process as the service boundary; renderer reaches it via secure preload IPC bridge, never direct HTTP from remote origins and never direct DB access.

**Rationale**: Keeps business logic UI-independent and unit-testable (constitution Principle V) while honoring the section-5 security posture (contextIsolation on, nodeIntegration off).

**Alternative rejected**: Pure IPC handlers with no service layer - couples transport to logic and complicates future multi-surface needs.

## D3 - Testing Strategy

**Decision**: Vitest for unit/integration; Playwright Electron driver for E2E smoke in this phase. Tests are mandatory (constitution sections 13-14), not optional.

**Alternative rejected**: Jest - slower TS/ESM setup alongside Vite.

## D4 - First-Run Initialization Safety

**Decision**: Idempotent migrate-on-startup guarded by a marker table; interrupted runs detected and resumed/repaired transactionally.

**Rationale**: Constitution sections 6, 17, and 52 require addressing partial-failure scenarios for persistent data.

## Tooling Note

Windows host executes repo scripts through WSL bash (`bash -c` with escaped-space path `/mnt/c/Users/M.RAHEEM/Desktop/chapter\ 1\ to\ 30/...`). PowerShell-native equivalents may be added later.
