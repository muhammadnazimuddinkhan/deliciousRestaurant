import type { PrismaClient } from "@prisma/client";
import { logger } from "../lib/logger";

const SCHEMA_VERSION = 3;

// Versioned upgrades applied to databases initialized by an older bootstrap
// (ADR-0001). Key = target schema version; value = ordered statements.
const UPGRADES: Record<number, string[]> = {
  3: [
    `ALTER TABLE "Order" ADD COLUMN "customerName" TEXT`,
    `ALTER TABLE "Order" ADD COLUMN "tableLabel" TEXT`,
  ],
};
const DDL = [
  `CREATE TABLE IF NOT EXISTS "AppInitMarker" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "schemaVersion" INTEGER NOT NULL DEFAULT 1,
    "initializedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE TABLE IF NOT EXISTS "ApplicationSetting" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "key" TEXT NOT NULL,
    "value" TEXT,
    "description" TEXT NOT NULL,
    "isSensitive" BOOLEAN NOT NULL DEFAULT false
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "ApplicationSetting_key_key" ON "ApplicationSetting"("key")`,
  `CREATE TABLE IF NOT EXISTS "LogEntry" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "timestamp" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "severity" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "context" TEXT
  )`,
  `CREATE INDEX IF NOT EXISTS "LogEntry_timestamp_idx" ON "LogEntry"("timestamp")`,
  `CREATE TABLE IF NOT EXISTS "Category" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "Category_name_key" ON "Category"("name")`,
  `CREATE TABLE IF NOT EXISTS "InventoryItem" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "name" TEXT NOT NULL,
    "unit" TEXT NOT NULL,
    "quantity" REAL NOT NULL DEFAULT 0,
    "lowStockThreshold" REAL NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "InventoryItem_name_key" ON "InventoryItem"("name")`,
  `CREATE TABLE IF NOT EXISTS "MenuItem" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "categoryId" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "priceCents" INTEGER NOT NULL,
    "isAvailable" BOOLEAN NOT NULL DEFAULT true,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "MenuItem_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "Category" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "MenuItem_name_key" ON "MenuItem"("name")`,
  `CREATE INDEX IF NOT EXISTS "MenuItem_categoryId_idx" ON "MenuItem"("categoryId")`,
  `CREATE TABLE IF NOT EXISTS "MenuItemInventoryLink" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "menuItemId" INTEGER NOT NULL,
    "inventoryItemId" INTEGER NOT NULL,
    "quantityPerUnit" REAL NOT NULL,
    CONSTRAINT "MenuItemInventoryLink_menuItemId_fkey" FOREIGN KEY ("menuItemId") REFERENCES "MenuItem" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "MenuItemInventoryLink_inventoryItemId_fkey" FOREIGN KEY ("inventoryItemId") REFERENCES "InventoryItem" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "MenuItemInventoryLink_menuItemId_inventoryItemId_key" ON "MenuItemInventoryLink"("menuItemId", "inventoryItemId")`,
  `CREATE TABLE IF NOT EXISTS "StockMovement" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "inventoryItemId" INTEGER NOT NULL,
    "deltaQuantity" REAL NOT NULL,
    "reason" TEXT NOT NULL,
    "operationType" TEXT NOT NULL,
    "referenceType" TEXT,
    "referenceId" INTEGER,
    "userId" INTEGER,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "StockMovement_inventoryItemId_fkey" FOREIGN KEY ("inventoryItemId") REFERENCES "InventoryItem" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
  )`,
  `CREATE INDEX IF NOT EXISTS "StockMovement_inventoryItemId_idx" ON "StockMovement"("inventoryItemId")`,
  `CREATE INDEX IF NOT EXISTS "StockMovement_createdAt_idx" ON "StockMovement"("createdAt")`,
  `CREATE TABLE IF NOT EXISTS "Order" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "status" TEXT NOT NULL,
    "kitchenStatus" TEXT,
    "subtotalCents" INTEGER NOT NULL DEFAULT 0,
    "discountCents" INTEGER NOT NULL DEFAULT 0,
    "taxRateBps" INTEGER NOT NULL DEFAULT 0,
    "taxCents" INTEGER NOT NULL DEFAULT 0,
    "totalCents" INTEGER NOT NULL DEFAULT 0,
    "discountReason" TEXT,
    "notes" TEXT,
    "customerName" TEXT,
    "tableLabel" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "paidAt" DATETIME
  )`,
  `CREATE INDEX IF NOT EXISTS "Order_status_idx" ON "Order"("status")`,
  `CREATE INDEX IF NOT EXISTS "Order_createdAt_idx" ON "Order"("createdAt")`,
  `CREATE TABLE IF NOT EXISTS "OrderItem" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "orderId" INTEGER NOT NULL,
    "menuItemId" INTEGER NOT NULL,
    "nameSnapshot" TEXT NOT NULL,
    "unitPriceCents" INTEGER NOT NULL,
    "quantity" INTEGER NOT NULL,
    "lineTotalCents" INTEGER NOT NULL,
    CONSTRAINT "OrderItem_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "OrderItem_menuItemId_fkey" FOREIGN KEY ("menuItemId") REFERENCES "MenuItem" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
  )`,
  `CREATE INDEX IF NOT EXISTS "OrderItem_orderId_idx" ON "OrderItem"("orderId")`,
  `CREATE TABLE IF NOT EXISTS "Payment" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "orderId" INTEGER NOT NULL,
    "method" TEXT NOT NULL,
    "amountCents" INTEGER NOT NULL,
    "tenderedCents" INTEGER,
    "changeCents" INTEGER NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL,
    "refundReason" TEXT,
    "refundedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Payment_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
  )`,
  `CREATE INDEX IF NOT EXISTS "Payment_orderId_idx" ON "Payment"("orderId")`,
  `CREATE INDEX IF NOT EXISTS "Payment_status_idx" ON "Payment"("status")`,
  `CREATE TABLE IF NOT EXISTS "CashDrawerSession" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "status" TEXT NOT NULL,
    "openingFloatCents" INTEGER NOT NULL,
    "expectedCashCents" INTEGER,
    "countedCashCents" INTEGER,
    "varianceCents" INTEGER,
    "openedByUserId" INTEGER,
    "closedByUserId" INTEGER,
    "openedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "closedAt" DATETIME
  )`,
  `CREATE INDEX IF NOT EXISTS "CashDrawerSession_status_idx" ON "CashDrawerSession"("status")`,
  `CREATE TABLE IF NOT EXISTS "User" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "username" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "passwordSalt" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastLoginAt" DATETIME
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "User_username_key" ON "User"("username")`,
  `CREATE TABLE IF NOT EXISTS "AuditEvent" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "userId" INTEGER,
    "action" TEXT NOT NULL,
    "entityType" TEXT,
    "entityId" INTEGER,
    "detail" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE INDEX IF NOT EXISTS "AuditEvent_createdAt_idx" ON "AuditEvent"("createdAt")`,
];

export type InitResult = { status: "created" | "reused" | "repaired" };

export async function ensureSchema(prisma: PrismaClient): Promise<InitResult> {
  const marker = await prisma.appInitMarker.findUnique({ where: { id: 1 } }).catch(() => null);
  const markerVersion = marker?.schemaVersion ?? 0;
  if (markerVersion >= SCHEMA_VERSION) {
    await logger.info("Database schema verified", { status: "reused" });
    return { status: "reused" };
  }
  const tablesBefore = await tableCount(prisma);
  await prisma.$transaction(async (tx) => {
    if (markerVersion === 0) {
      for (const stmt of DDL) await tx.$executeRawUnsafe(stmt);
    } else {
      for (let v = markerVersion + 1; v <= SCHEMA_VERSION; v++) {
        for (const stmt of UPGRADES[v] ?? []) {
          const column = /ADD COLUMN "([^"]+)"/.exec(stmt)?.[1];
          if (column) {
            const cols = await tx.$queryRawUnsafe<{ name: string }[]>(`PRAGMA table_info("Order")`);
            if (cols.some((c) => c.name === column)) continue;
          }
          await tx.$executeRawUnsafe(stmt);
        }
      }
    }
    if (marker) {
      await tx.appInitMarker.update({
        where: { id: 1 },
        data: { schemaVersion: SCHEMA_VERSION },
      });
    } else {
      await tx.appInitMarker.create({ data: { id: 1, schemaVersion: SCHEMA_VERSION } });
    }
  });
  const status: InitResult["status"] = tablesBefore === 0 ? "created" : "repaired";
  await logger.info("Database schema ready", { status });
  return { status };
}

async function tableCount(prisma: PrismaClient): Promise<number> {
  try {
    const rows = await prisma.$queryRawUnsafe<{ n: number }[]>(
      `SELECT COUNT(*) AS n FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'`,
    );
    return Number(rows[0]?.n ?? 0);
  } catch {
    return 0;
  }
}
