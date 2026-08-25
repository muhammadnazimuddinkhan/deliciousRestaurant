---
id: 0002
title: plan edit order in pos
stage: plan
date: 2026-08-25
surface: opencode-cli
model: ox-alpha
feature: 005-edit-order-pos
branch: 005-edit-order-pos
user: M.RAHEEM
command: /sp.plan
labels: [plan, pos, orders, editing, renderer-only]
links:
  spec: specs/005-edit-order-pos/spec.md
  ticket:
  adr:
  pr:
files:
  - path: specs/005-edit-order-pos/plan.md
    action: created
  - path: specs/005-edit-order-pos/research.md
    action: created
  - path: specs/005-edit-order-pos/data-model.md
    action: created
  - path: specs/005-edit-order-pos/contracts/rpc-contracts.md
    action: created
  - path: specs/005-edit-order-pos/quickstart.md
    action: created
  - path: AGENTS.md
    action: updated
tests:
  - status: not-run
    note: planning phase only; no code changes yet
---

## Prompt

(No additional user input — `/sp.plan` invoked with empty arguments; feature context from `specs/005-edit-order-pos/spec.md` on branch `005-edit-order-pos`.)

Execute the plan workflow for the feature "Edit Existing Order in Current Sale Screen": run setup-plan.sh, load spec + constitution, fill Technical Context and Constitution Check, generate Phase 0 research.md resolving all unknowns, generate Phase 1 data-model.md / contracts / quickstart.md, update agent context via update-agent-context.sh opencode, re-evaluate Constitution Check post-design, then stop and report artifacts. (Full command outline per `.specify/templates/commands/plan.md`; key constraints from the feature description: reuse existing POS/New Sale component instead of a separate edit window; reuse existing backend services/APIs/models/validation/business rules — e.g., PUT/PATCH-style update where available; do not duplicate order-management logic; do not break the New Sale workflow; preserve auth/role permissions and audit rules; handle loading, saving, errors, and unsaved changes.)

## Response snapshot

Ran setup-plan.sh → FEATURE_SPEC/IMPL_PLAN/SPECS_DIR/BRANCH parsed for 005-edit-order-pos. Constitution file is an unfilled template, so gates were evaluated against repo conventions (same approach as feature 004) — all PASS pre- and post-design. Inspected PosView.tsx, OrdersView.tsx, OrderDetailModal.tsx, OrderPickerModal wiring, App.tsx nav mechanism, order.service.ts, rpc/index.ts, lib/orderStatus.ts to ground every decision.

Key design decisions (research.md D1–D8):

- D1 Reuse PosView as sole edit surface; OrderDetailModal stays read-only viewer.
- D2 Live-persist model retained; Discard = snapshot + inverse-op restore through existing RPCs; Save/Done = session end (data already in place).
- D3 Cross-view handoff via tiny in-memory singleton (posEditRequest.ts) + existing "nav" CustomEvent, since App swaps views on tab change.
- D4 Reuse expectedUpdatedAt staleness guard + stale-reload UX from OrderDetailModal (FR-008).
- D5 canEdit() routing: editable → POS cart; finalized → read-only modal.
- D6 Zero backend/schema/preload changes — all needed RPCs exist (order.get/addItem/removeItem/setQuantity/setCustomerInfo/setDiscountTax/cancel, payment.pay).
- D7 Orders freshness via existing 2 s poll + focus refetch.
- D8 Tests: unit helpers, integration restore-cycle, E2E acceptance journey; orders-page.e2e.spec.ts updated in lockstep (intentional routing change recorded in Complexity Tracking).

Artifacts generated: plan.md (summary, technical context, constitution check, project structure), research.md, data-model.md (entities unchanged + non-persisted EditSession + discard algorithm + state diagram), contracts/rpc-contracts.md (reused RPC contracts + 2 internal renderer contracts + test selectors), quickstart.md (run/test/manual QA). update-agent-context.sh opencode updated AGENTS.md with feature 005 entry.

## Outcome

- ✅ Impact: Complete implementation plan; renderer-only scope confirmed (0 server/electron/prisma changes); ready for /sp.tasks.
- 🧪 Tests: None executed (planning); testing strategy defined in D8 + quickstart commands.
- 📁 Files: 5 new spec artifacts under specs/005-edit-order-pos/, AGENTS.md refreshed.
- 🔁 Next prompts: /sp.tasks for 005-edit-order-pos.
- 🧠 Reflection: Smallest-change principle held — no new IPC channels and no backend edits because granular mutations already exist; the only novel logic is renderer-side snapshot/diff for Discard semantics.

## Evaluation notes (flywheel)

- Failure modes observed: none.
- Graders run and results (PASS/FAIL): Constitution Check table PASS (9 gates) pre-design and post-design re-check PASS.
- Prompt variant (if applicable): N/A
- Next experiment (smallest change to try): tasks phase should sequence pure-lib helpers first (TDD-friendly), then PosView integration, then routing/E2E lockstep updates.
