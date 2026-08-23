import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { PrismaClient } from "@prisma/client";
import { ensureSchema } from "../../server/services/db-init.service";

let dataDir: string;
let prisma: PrismaClient;

beforeEach(() => {
  dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "delicious-reuse-"));
  prisma = new PrismaClient({
    datasources: { db: { url: `file:${path.join(dataDir, "app.db")}` } },
  });
});

afterEach(async () => {
  await prisma.$disconnect();
  fs.rmSync(dataDir, { recursive: true, force: true });
});

describe("relaunch reuses existing store", () => {
  it("preserves data and skips re-initialization", async () => {
    await prisma.$connect();
    await ensureSchema(prisma);
    await prisma.applicationSetting.create({
      data: { key: "windowWidth", value: "1400", description: "width", isSensitive: false },
    });

    const second = await ensureSchema(prisma);
    expect(second.status).toBe("reused");

    const preserved = await prisma.applicationSetting.findUnique({ where: { key: "windowWidth" } });
    expect(preserved?.value).toBe("1400");

    const count = await prisma.appInitMarker.count();
    expect(count).toBe(1);
  }, 20000);
});
