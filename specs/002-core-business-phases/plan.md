# Implementation Plan: Core Business Phases 2-8 (+9/10/11)

**Branch**: `002-core-business-phases` | **Date**: 2026-08-23

## Technical Context

Stack unchanged (Electron+React+TS+Express+Prisma+SQLite). Additions: node:crypto scrypt auth, in-memory token sessions, VACUUM INTO backups.

## Constitution Check

Gates A-G: PASS - spec bounded, no fake payment gateway (recorded card), transactions wrap order pay/refund/deductions, role guards on sensitive ops, tests mandatory per phase.

## Structure

server/services/_.service.ts pure functions(prisma,logger)->results; server/rpc registry maps name->{roles,handler}; electron main dispatches ipc rpc with allowlist; express mounts /health,/auth/_,/rpc-manifest. Renderer tabbed shell consuming window.api.invoke.

## Complexity Tracking

| Violation                                 | Why Needed                                                                                    | Alternative Rejected                                                |
| ----------------------------------------- | --------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| RPC-over-IPC instead of full REST surface | single uniform secure transport for renderer; avoids loopback HTTP auth token leakage surface | plain REST+token headers (larger attack surface in desktop context) |

Schema v2 adds: Category, MenuItem, MenuItemInventoryLink, InventoryItem, StockMovement, Order, OrderItem, Payment, CashDrawerSession, User, AuditEvent. ensureSchema upgrades marker.schemaVersion idempotently.
