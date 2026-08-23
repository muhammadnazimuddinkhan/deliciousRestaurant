import fs from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { makeDb } from "../helpers/db";
import { createBackup, listBackups } from "../../server/services/backup.service";

let db: Awaited<ReturnType<typeof makeDb>>;
beforeEach(async () => { db = await makeDb(); });
afterEach(async () => { await db.cleanup(); });

describe("P9 backup", () => {
  it("creates a non-empty snapshot and lists it", async () => {
    const res = await createBackup(db.prisma, db.dataDir);
    expect(res.sizeBytes).toBeGreaterThan(0);
    expect(fs.existsSync(res.file)).toBe(true);
    const list = listBackups(db.dataDir);
    expect(list).toHaveLength(1);
    expect(list[0].file).toContain("app-");
  });

  it("keeps data accessible after backup", async () => {
    await db.prisma.category.create({ data: { name: "Post" } });
    await createBackup(db.prisma, db.dataDir);
    expect(await db.prisma.category.count()).toBe(1);
  });
});
