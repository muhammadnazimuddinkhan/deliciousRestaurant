import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { PrismaClient } from "@prisma/client";
import { ensureSchema } from "../../server/services/db-init.service";

export async function makeDb() {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "delicious-biz-"));
  const prisma = new PrismaClient({
    datasources: { db: { url: `file:${path.join(dataDir, "app.db")}` } },
  });
  await prisma.$connect();
  await ensureSchema(prisma);
  return {
    prisma,
    dataDir,
    cleanup: async () => {
      await prisma.$disconnect();
      fs.rmSync(dataDir, { recursive: true, force: true });
    },
  };
}
