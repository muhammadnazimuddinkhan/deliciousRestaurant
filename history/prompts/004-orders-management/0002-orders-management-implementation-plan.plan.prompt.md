---
id: 0002
title: orders-management-implementation-plan
stage: plan
date: 2026-08-25
surface: opencode-cli
model: ox-alpha
feature: 004-orders-management
branch: 004-orders-management
user: M.RAHEEM
command: /sp.plan
labels: [plan, research, data-model, contracts, quickstart]
links:
  spec: specs/004-orders-management/spec.md
  ticket:
  adr: ADR-0001 (versioned DDL bootstrap — referenced, not amended)
  pr:
files:
  - specs/004-orders-management/plan.md
  - specs/004-orders-management/research.md
  - specs/004-orders-management/data-model.md
  - specs/004-orders-management/contracts/rpc-contracts.md
  - specs/004-orders-management/quickstart.md
  - AGENTS.md
tests:
  - none (planning phase; no code changes)
---

## Prompt

/sp.plan — user input empty. Command outline (verbatim essentials):

1. **Setup**: Run `.specify/scripts/bash/setup-plan.sh --json` from repo root and parse JSON for FEATURE_SPEC, IMPL_PLAN, SPECS_DIR, BRANCH.
2. **Load context**: Read FEATURE_SPEC and `.specify/memory/constitution.md`. Load IMPL_PLAN template (already copied).
3. **Execute plan workflow**: Follow the structure in IMPL_PLAN template to:
   - Fill Technical Context (mark unknowns as "NEEDS CLARIFICATION")
   - Fill Constitution Check section from constitution
   - Evaluate gates (ERROR if violations unjustified)
   - Phase 0: Generate research.md (resolve all NEEDS CLARIFICATION)
   - Phase 1: Generate data-model.md, contracts/, quickstart.md
   - Phase 1: Update agent context by running the agent script
   - Re-evaluate Constitution Check post-design
4. **Stop and report**: Command ends after Phase 2 planning. Report branch, IMPL_PLAN path, and generated artifacts.

Phase 0: Extract unknowns from Technical Context; generate research agents; consolidate findings in `research.md` using Decision / Rationale / Alternatives considered format.

Phase 1: Extract entities from feature spec → `data-model.md` (entity name, fields, relationships, validation rules, state transitions); generate API contracts from functional requirements → `/contracts/`; run `.specify/scripts/bash/update-agent-context.sh opencode`.

Key rules: Use absolute paths; ERROR on gate failures or unresolved clarifications. As the main request completes, create and complete a PHR for stage `plan`.

## Response snapshot

Ran setup-plan.sh → branch `004-orders-management`, IMPL_PLAN at specs/004-orders-management/plan.md. Constitution file is unfilled template → gates evaluated against repo conventions + ADR-0001 as in feature 003; PASS with two documented deviations in Complexity Tracking.

Grounded planning in read-only inspection of: App.tsx (NAV array, DEFAULT_TAB, nav-event pattern), PosView.tsx (cart add/remove-line mechanics, "Confirm → Kitchen" copy), KitchenView.tsx, DashboardView.tsx (kitchen.board card, nav CustomEvent), order.service.ts (ORDER_STATUSES DRAFT/CONFIRMED/PAID/COMPLETED/CANCELLED/REFUNDED; KITCHEN_STATUSES + transition matrix; recompute() via computeTotals; DRAFT-only item guards), payment.service.ts (payment-capture = immutability boundary; stock deductions at pay time), report.service.ts, rpc/index.ts full registry (36 ops), db-init.service.ts (SCHEMA_VERSION=2 versioned-DDL bootstrap; unreachable upgrade branch noted), schema.prisma, orders.test.ts (:67 /draft/i pin), shell-launch + kitchen-board e2e specs.

Artifacts generated:

- plan.md — Technical Context, Constitution Check table (PASS ×8, post-design re-check PASS), project structure (new OrdersView/OrderPickerModal/OrderDetailModal/lib/orderStatus.ts; deletions KitchenView.tsx only; server additive service+registry entries), Complexity Tracking with the two justified deviations.
- research.md — D1 bucket mapping (Pending←DRAFT, Preparing←CONFIRMED, Completed←PAID|COMPLETED, Cancelled←CANCELLED|REFUNDED; badges always show stored status); D2 single order.listDay RPC + client-side search/counts; D3 2 s polling + refetch-after-action; D4 schema v2→v3 via versioned-DDL bootstrap (customerName/tableLabel nullable TEXT; no prisma/migrations dir per ADR-0001); D5 editing-window widening DRAFT→DRAFT|CONFIRMED-unpaid (stock deductions happen at pay time so pre-payment edits are safe); D6 additive order.setQuantity through existing recompute(); D7 optional expectedUpdatedAt optimistic concurrency inside transaction; D8 renderer-only kitchen removal keeping kitchen.* RPCs (Dashboard card + Orders-page advance control) and KITCHEN role landing on Orders; D9 pure-function search (#id/customer/table substring); D10 test additions + lockstep updates (orders.test.ts:67, shell-launch nav arrays, kitchen-board.e2e.spec.ts replaced by orders-page.e2e.spec.ts).
- data-model.md — entity tables (Order +2 new nullable columns), unchanged OrderItem/Payment, bucket mapping, transition diagram, new validation rules, migration delivery steps.
- contracts/rpc-contracts.md — order.listDay (ALL), order.setQuantity (CASHIER_PLUS), order.setCustomerInfo (CASHIER_PLUS) full payload/result/error contracts; widened addItem/removeItem guard + optional expectedUpdatedAt; audit actions incl. newly audited cancel; renderer lib/orderStatus.ts function signatures; zero IPC/preload changes.
- quickstart.md — dev/build/test commands, suite map, 10-step manual QA script, troubleshooting.
- update-agent-context.sh opencode → AGENTS.md refreshed with current technical context.

## Outcome

- ✅ Impact: Phase 0 + Phase 1 complete; all NEEDS CLARIFICATION resolved (none required); constitution gates pass pre- and post-design; codebase untouched.
- 🧪 Tests: None executed (planning phase); test _plan_ defined (3 new suites + 2 lockstep updates + 1 e2e replacement).
- 📁 Files: 5 spec artifacts created/updated under specs/004-orders-management/ + AGENTS.md context refresh + this PHR.
- 🔁 Next prompts: /sp.tasks (Phase 2) → red/green implementation turns.
- 🧠 Reflection: The decisive discovery was that editing is DRAFT-only today while the spec requires editing preparing orders, and that this repo's migration mechanism is the ADR-0001 bootstrap rather than prisma migrate — both resolved by documented, minimal deviations instead of parallel architecture.

## Evaluation notes (flywheel)

- Failure modes observed: one Write tool call failed JSON serialization on a long contract document; retry succeeded (no content loss).
- Graders run and results (PASS/FAIL): Constitution gate table PASS ×8 pre-design; post-design re-check PASS with deviations logged; no unresolved clarifications (PASS).
- Prompt variant (if applicable): n/a
- Next experiment (smallest change to try): n/a
