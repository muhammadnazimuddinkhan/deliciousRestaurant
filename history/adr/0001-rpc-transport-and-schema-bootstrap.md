# ADR-0001: RPC-over-IPC transport and versioned DDL schema bootstrap

- **Status:** Accepted
- **Date:** 2026-08-23
- **Feature:** 001-project-foundation, 002-core-business-phases
- **Context:** Delicious Restaurant is an offline-first Windows desktop POS application.
  The renderer must never touch the database directly (constitution sections 4-5), all
  business operations require role-based authorization (Phase 8), and the embedded
  SQLite store must survive first-run interruption and evolve across releases without a
  migration runner dependency at runtime. Two coupled decisions emerged during Phases 1
  and 2-8 and are documented together as one decision cluster.

## Decision

**Transport - RPC over secure IPC with a central registry.**
All renderer-to-backend calls traverse a single Electron IPC channel (`rpc`) carrying
`{name, payload, token}` envelopes. A server-side registry (`server/rpc/index.ts`) maps
36 operation names to handlers annotated with required roles; dispatch resolves the
session token, enforces the role gate, normalizes errors into
`{ok:false,status,userMessage}` envelopes, and logs unexpected failures with full
diagnostics while returning friendly messages to the UI. Express remains mounted in the
main process for `/health` plus future local integrations; it is not exposed as the
renderer's general API surface.

**Persistence bootstrap - idempotent DDL with a schema-version marker.**
`ensureSchema` runs inside one transaction on every startup: `CREATE TABLE/INDEX IF NOT
EXISTS` statements for the full v2 model set, guarded by an `AppInitMarker` row whose
`schemaVersion` column records applied level (v1 -> v2 upgrade path exercised). Because
every statement is IF-NOT-EXISTS and the marker commits atomically with the DDL,
interrupted initialization is self-repairing on next launch (created / reused /
repaired outcomes covered by integration tests).

## Consequences

### Positive

- One auditable authorization choke point: every operation's role requirement is
  declared next to its handler; no endpoint can bypass the guard
- No HTTP auth tokens traversing loopback TCP from the renderer; smaller attack surface,
  no CORS/port-scanning concerns for a desktop app
- Business services stay pure functions of `(prisma, payload, actor)` - unit-testable
  without Electron or HTTP
- Schema upgrades need no bundled Prisma Migrate engines or CLI in packaged builds;
  startup cost is a handful of no-op DDL statements
- Partial-failure safety is structural (transactional marker), verified by
  db-interrupted tests rather than by convention

### Negative

- Custom envelope protocol means no off-the-shelf REST tooling (OpenAPI, Postman)
  against the live surface; contract documentation lives in the registry manifest
- Adding DDL for future models must follow the IF-NOT-EXISTS + version-bump discipline;
  destructive column changes will eventually require a real migration strategy beyond
  this mechanism (documented limitation, revisit before any schema-breaking release)
- In-memory session store means restart signs users out (accepted single-workstation
  trade-off recorded in the acceptance report)

## Alternatives Considered

- **Full REST + bearer tokens over loopback:** rejected - wider surface (CORS, port
  binding, token-in-header leakage patterns) for no benefit when both peers live in the
  same process tree; kept only /health unauthenticated for diagnostics parity
- **Prisma Migrate deploy at runtime:** rejected - requires shipping migration engine +
  CLI binaries in the installer and complicates locked-database upgrade windows; our
  marker+DDL approach covers additive evolution which matches the product roadmap
- **Direct Prisma calls from renderer via nodeIntegration:** rejected outright -
  violates constitution security posture (contextIsolation on, nodeIntegration off)

## References

- Feature Spec: specs/002-core-business-phases/spec.md (and specs/001-project-foundation/spec.md)
- Implementation Plan: specs/002-core-business-phases/plan.md (Complexity Tracking row)
- Related ADRs: none (first)
- Evaluator Evidence: history/prompts/002-core-business-phases/0001-implement-all-business-phases.green.prompt.md (47+4 green gates); PHR 0004 under 001-project-foundation
