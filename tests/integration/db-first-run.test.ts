import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { PrismaClient } from "@prisma/client";
import { ensureSchema } from "../../server/services/db-init.service";

let dataDir: string;
let prisma: PrismaClient;

beforeEach(() => {
  dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "delicious-first-run-"));
  prisma = new PrismaClient({
    datasources: { db: { url: `file:${path.join(dataDir, "app.db")}` } },
  });
});

afterEach(async () => {
  await prisma.$disconnect();
  fs.rmSync(dataDir, { recursive: true, force: true });
});

describe("first-run initialization", () => {
  it("creates schema transactionally on fresh environment", async () => {
    await prisma.$connect();
    const result = await ensureSchema(prisma);
    expect(result.status).toBe("created");

    const marker = await prisma.appInitMarker.findUnique({ where: { id: 1 } });
    expect(marker).not.toBeNull();

    const tables = await prisma.$queryRawUnsafe<{ name: string }[]>(
      `SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'`,
    );
    const names = tables.map((t) => t.name);
    expect(names).toEqual(
      expect.arrayContaining(["ApplicationSetting", "LogEntry", "AppInitMarker"]),
    );
  }, 20000);

  it("is idempotent - second call reports reused", async () => {
    await prisma.$connect();
    await ensureSchema(prisma);
    const second = await ensureSchema(prisma);
    expect(second.status).toBe("reused");
  }, 20000);
});
