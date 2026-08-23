# Feature Specification: Core Business Phases 2-8

**Feature Branch**: `002-core-business-phases` | **Created**: 2026-08-23 | **Status**: Draft
**Input**: User directive "complete all phases" (Constitution roadmap Phases 2-11)

## Scope

Phases 2-8 business core + Phase 9 hardening + Phase 10 packaging + Phase 11 acceptance.

- **P2 Menu**: categories + items, integer-cent prices, availability, CRUD validation
- **P3 POS**: draft->confirm->pay lifecycle; server-side totals; discount/tax via basis points; receipts data
- **P4 Inventory**: stock ledger (every delta recorded: reason/type/ref/user), low-stock alerts, recipe-linked sale deductions, negative-stock prevention, sale reversal on refund
- **P5 Payments/Cash**: methods cash/card(recorded), partial payments, change calc, refunds (manager), drawer sessions with variance, daily close summary
- **P6 Kitchen**: queued->preparing->ready->served->completed transition matrix
- **P7 Reports**: sales summary, top items, category mix, payment mix, refunds/cancellations, cash summary - exact aggregates from persisted data
- **P8 Users/Security**: scrypt-hashed credentials, five roles, token sessions, role-guarded operations, audit events on sensitive actions; first-run admin creation (no default creds)
- **P9 Hardening**: backup via VACUUM INTO, regression expansion, edge cases
- **P10 Packaging**: NSIS artifact via electron-builder
- **P11 Acceptance**: full gate + section-53 report

## Key Decisions (defaults per constitution)

- All money as INTEGER cents; deterministic half-up rounding; tax default 0 bps until configured (no invented jurisdiction rates)
- Card payments recorded manually (no external paid gateway - constitution stop-condition avoided)
- RPC-style typed bridge over IPC for all renderer calls; REST kept for /health and auth bootstrap; manifest endpoint documents contract

## Success Criteria

- SC-P2..P8: each phase service layer passes dedicated integration tests covering happy path + guard rails (exact assertions in tasks)
- SC-P9: `npm test` all green including new suites; backup produces non-empty file
- SC-P10: `npm run dist` emits Windows installer artifact
- SC-P11: constitution section-53 acceptance report produced with PASS gates
