# Delicious Restaurant

Desktop restaurant management and POS application. Implemented phases: foundation,
menu management, POS with payments and cash drawer, auditable inventory, kitchen
workflow, reporting, users/roles/audit, backups, and Windows packaging.

## Interface & Currency (003-pos-ui-redesign)

The UI is a professional commercial POS shell: sidebar navigation (role-aware),
top bar with live health status and user identity, a real-data Dashboard,
cashier-optimized POS with search/quantity steppers, checkout modal, dual-copy
receipts (CASHIER COPY / CUSTOMER COPY) with preview and sequential printing,
kitchen ticket board, and redesigned management screens.

- **Currency**: every monetary value renders through the centralized PKR
  formatter (`src/renderer/lib/currency.ts`) as `Rs. 1,500` / `Rs. 1,250.50`.
  Run `node tools/currency-scan.cjs` to prove no `$`/`USD`/`EUR`/`GBP` remains.
- **Receipts**: after payment the receipt payload (already returned by
  `payment.pay`) is rendered for preview and printed via Electron's built-in
  pipeline through the whitelisted `receipt:print` IPC channel; Print Both
  Copies submits cashier first, then customer. Printing failures never affect
  recorded sales.

## Prerequisites

- Node.js 20 LTS + npm 10+
- Windows 10/11

## Setup

```powershell
npm install
```

Note (restricted networks): if the Electron binary or Prisma engines fail to download,
see docs/troubleshooting.md for mirror instructions.

## Commands

| Command         | Purpose                                                         |
| --------------- | --------------------------------------------------------------- |
| `npm run dev`   | Launch app in development (Vite dev server + Electron)          |
| `npm test`      | Unit + integration (Vitest) and E2E smoke (Playwright/Electron) |
| `npm run lint`  | ESLint + Prettier check                                         |
| `npm run build` | Type-compile main process and bundle renderer                   |

## Architecture

```
Electron main process (electron/)
        |
Internal services - Express mounted in main (server/)
        |
Business logic / services (server/services)
        |
Data access - Prisma (prisma/schema.prisma)
        |
SQLite (per-user data directory, app.db)
```

The renderer (`src/renderer/`, React) never touches the database; it communicates only
through a typed preload IPC bridge exposing whitelisted channels.

Full details: specs/001-project-foundation/plan.md

## Feature workflow

Spec-driven development via SpecKit commands (/sp.specify -> /sp.plan -> /sp.tasks ->
implementation). Governing rules: .specify/memory/constitution.md
