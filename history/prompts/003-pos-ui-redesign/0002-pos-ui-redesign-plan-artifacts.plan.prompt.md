---
id: 0002
title: pos-ui-redesign-plan-artifacts
stage: plan
date: 2026-08-24
surface: opencode-cli
model: ox-alpha (x-preview-f-free)
feature: 003-pos-ui-redesign
branch: 003-pos-ui-redesign
user: M.RAHEEM
command: /sp.plan
labels: [plan, research, data-model, contracts, pkr, receipts]
links:
  spec: specs/003-pos-ui-redesign/spec.md
  ticket:
  adr:
  pr:
files:
  - specs/003-pos-ui-redesign/plan.md
  - specs/003-pos-ui-redesign/research.md
  - specs/003-pos-ui-redesign/data-model.md
  - specs/003-pos-ui-redesign/contracts/rpc-and-ipc-contracts.md
  - specs/003-pos-ui-redesign/quickstart.md
  - AGENTS.md
tests:
  - none-yet (plan phase; test additions specified in plan.md Project Structure)
---

## Prompt

```text
(sp.plan — user input empty; workflow instructions only)

1. Setup: Run `.specify/scripts/bash/setup-plan.sh --json` from repo root and parse JSON for FEATURE_SPEC, IMPL_PLAN, SPECS_DIR, BRANCH.
2. Load context: Read FEATURE_SPEC and `.specify/memory/constitution.md`. Load IMPL_PLAN template (already copied).
3. Execute plan workflow: Fill Technical Context (mark unknowns as "NEEDS CLARIFICATION"); Fill Constitution Check section from constitution; Evaluate gates (ERROR if violations unjustified); Phase 0: Generate research.md (resolve all NEEDS CLARIFICATION); Phase 1: Generate data-model.md, contracts/, quickstart.md; Phase 1: Update agent context by running the agent script; Re-evaluate Constitution Check post-design.
4. Stop and report after Phase 2 planning: branch, IMPL_PLAN path, and generated artifacts.

Phase 0 (Outline & Research): extract unknowns from Technical Context → research tasks → consolidate findings in research.md using Decision/Rationale/Alternatives format.

Phase 1 (Design & Contracts): extract entities from feature spec → data-model.md (entity name, fields, relationships, validation rules, state transitions); generate API contracts from functional requirements → OpenAPI/GraphQL-style output under contracts/; run `.specify/scripts/bash/update-agent-context.sh opencode` to update the agent-specific context file preserving manual additions.

Key rules: absolute paths; ERROR on gate failures or unresolved clarifications. Command ends after Phase 2 planning.

(Also per global instructions) As the main request completes, create and complete a PHR via `.specify/scripts/bash/create-phr.sh --title "<title>" --stage plan --feature <name> --json`, fill YAML + body embedding full PROMPT_TEXT verbatim and concise RESPONSE_TEXT; validate no unresolved placeholders and report ID + path + stage + title.
```

## Response snapshot

Plan phase completed for `003-pos-ui-redesign`; no code implementation performed.

1. **Setup**: `setup-plan.sh` produced FEATURE_SPEC/IMPL_PLAN paths on branch `003-pos-ui-redesign`.
2. **Constitution finding**: `.specify/memory/constitution.md` contains only template placeholders (no ratified principles). Gates were therefore evaluated against repo conventions from features 001–002 + spec constraints — **all PASS** (bounded spec, no fake data, financial math untouched, role-guarded additions, tests mandatory, whitelisted-IPC security posture preserved). Post-design re-check still PASS with one documented deviation.
3. **Technical Context**: TS 5.6 strict / Node 20 / Electron 31.7 / React 18.3 / Vite 5.4 / Prisma 5.20 SQLite (schema unchanged) / Vitest + Playwright; zero new dependencies; targets 1366×768+ Windows desktop.
4. **Phase 0 — research.md** (D1–D9): deterministic manual `Rs.` formatter over Intl-currency (locale drift rejected); single receipt view-model + shared preview/print markup; printing via Electron built-in hidden-BrowserWindow `webContents.print({silent}, cb)` with per-copy awaited callbacks for guaranteed cashier→customer sequencing (verified against Electron docs; third-party POS-print packages rejected as new deps); restaurant profile on existing `ApplicationSetting` keys (`restaurant.name/address/phone/receiptFooter`); plain-CSS token design system (no Tailwind/CSS-in-JS/icons pkg); dashboard sourcing incl. one additive read-only `report.recentOrders`; native-focus keyboard strategy; additive testing strategy with extracted E2E bootstrap helper; palette evolution with AA contrast.
5. **Phase 1 artifacts**:
   - `data-model.md`: DisplayMoney module contract; ReceiptCopy view model (both copies derive from one payment payload); RestaurantProfile settings keys w/ validation; NavigationModule role registry; TicketStatusPresentation mapping; explicit "no schema change" integrity rules.
   - `contracts/rpc-and-ipc-contracts.md`: new IPC `receipt:print` (ordered copies, per-copy results, no DB access), new RPCs `settings.getProfile` (all roles), `settings.updateRestaurantProfile` (ADMIN/MANAGER), `report.recentOrders` (MGR_ADMIN, read-only, clamped limit); all ~33 existing operations pinned byte-compatible.
   - `quickstart.md`: commands, 7 manual QA scenarios mapped to stories (incl. PKR scan + printer-offline path), keyboard spot-checks, exit criteria.
   - `plan.md`: full template filled; Complexity Tracking documents the single justified violation (additive read-only recentOrders required by FR-011).
6. **Agent context**: `update-agent-context.sh opencode` regenerated AGENTS.md with feature stack entries.
7. **PHR**: this record (`0002`, stage plan).

## Outcome

- ✅ Impact: Planning complete through Phase 1; implementation not started (workflow stops after Phase 2 planning)
- 🧪 Tests: none run (planning-only phase); existing suites untouched; planned test additions enumerated in plan.md
- 📁 Files: plan.md, research.md, data-model.md, contracts/rpc-and-ipc-contracts.md, quickstart.md, AGENTS.md (agent context), this PHR
- 🔁 Next prompts: `/sp.tasks` for 003-pos-ui-redesign
- 🧠 Reflection: Printing was the only unknown requiring external verification — Electron's callback-based sequential print confirmed viable without dependencies; everything else reuses audited existing architecture
- Failure modes observed: constitution template unfilled — resolved by transparent convention-based gate table instead of inventing principles
- Graders run and results (PASS/FAIL): constitution/convention gates PASS (post-design re-check included)
- Prompt variant (if applicable): n/a
- Next experiment (smallest change to try): `/sp.tasks`
