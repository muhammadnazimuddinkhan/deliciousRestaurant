import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { PrismaClient } from "@prisma/client";
import { ensureSchema } from "../../server/services/db-init.service";

let dataDir: string;
let prisma: PrismaClient;

beforeEach(() => {
  dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "delicious-interrupted-"));
  prisma = new PrismaClient({
    datasources: { db: { url: `file:${path.join(dataDir, "app.db")}` } },
  });
});

afterEach(async () => {
  await prisma.$disconnect();
  fs.rmSync(dataDir, { recursive: true, force: true });
});

describe("interrupted initialization recovery", () => {
  it("repairs when tables exist but marker is missing", async () => {
    await prisma.$connect();

    await prisma.$executeRawUnsafe(
      `CREATE TABLE IF NOT EXISTS "ApplicationSetting" (
        "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
        "key" TEXT NOT NULL,
        "value" TEXT,
        "description" TEXT NOT NULL,
        "isSensitive" BOOLEAN NOT NULL DEFAULT false
      )`,
    );

    const result = await ensureSchema(prisma);
    expect(result.status).toBe("repaired");
    expect(await prisma.appInitMarker.count()).toBe(1);
    const tables = await prisma.$queryRawUnsafe<{ name: string }[]>(
      `SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'`,
    );
    expect(tables.map((x) => x.name)).toEqual(
      expect.arrayContaining(["ApplicationSetting", "LogEntry", "AppInitMarker"]),
    );
  }, 20000);

  it("completes when no tables exist at all", async () => {
    await prisma.$connect();
    const result = await ensureSchema(prisma);
    expect(result.status).toBe("created");
    expect(await prisma.appInitMarker.count()).toBe(1);
  }, 20000);
});
