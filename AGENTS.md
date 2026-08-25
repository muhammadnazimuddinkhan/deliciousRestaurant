# delicious Development Guidelines

Auto-generated from all feature plans. Last updated: 2026-08-24

## Active Technologies

- TypeScript 5.6 strict mode; Node.js 20 LTS; Electron 31.7 + React 18.3, Vite 5.4, Prisma 5.20 (untouched), Express 4.21 (health route only), Vitest 2.1, Playwright 1.47 — **no new dependencies added** (005-edit-order-pos)
- SQLite (`app.db`) via Prisma — **no schema changes** (schema stays at v3 from feature 004) (005-edit-order-pos)

- TypeScript 5.6 strict mode; Node.js 20 LTS; Electron 31.7 + React 18.3, Vite 5.4, Prisma 5.20, Express 4.21 (health route only), Vitest 2.1, Playwright 1.47 — **no new dependencies added** (004-orders-management)
- SQLite (`app.db`) via Prisma — additive only: two nullable columns on `Order` (`customerName`, `tableLabel`) via versioned-DDL bootstrap upgrade (schema v2 → v3); no table changes, no relationship changes, no data backfill required (004-orders-management)

- TypeScript 5.6 strict mode; Node.js 20 LTS; Electron 31.7 + React 18.3, Vite 5.4, Prisma 5.20, Express 4.21 (health route only), Vitest 2.1, Playwright 1.47 — **no new dependencies added** (003-pos-ui-redesign)

## Project Structure

```text
src/
tests/
```

## Commands

npm test && npm run lint

## Code Style

TypeScript 5.6 strict mode; Node.js 20 LTS; Electron 31.7: Follow standard conventions

## Recent Changes

- 005-edit-order-pos: Added TypeScript 5.6 strict mode; Node.js 20 LTS; Electron 31.7 + React 18.3, Vite 5.4, Prisma 5.20 (untouched), Express 4.21 (health route only), Vitest 2.1, Playwright 1.47 — **no new dependencies added**

- 004-orders-management: Added TypeScript 5.6 strict mode; Node.js 20 LTS; Electron 31.7 + React 18.3, Vite 5.4, Prisma 5.20, Express 4.21 (health route only), Vitest 2.1, Playwright 1.47 — **no new dependencies added**

- 003-pos-ui-redesign: Added TypeScript 5.6 strict mode; Node.js 20 LTS; Electron 31.7 + React 18.3, Vite 5.4, Prisma 5.20, Express 4.21 (health route only), Vitest 2.1, Playwright 1.47 — **no new dependencies added**

<!-- MANUAL ADDITIONS START -->
<!-- MANUAL ADDITIONS END -->
