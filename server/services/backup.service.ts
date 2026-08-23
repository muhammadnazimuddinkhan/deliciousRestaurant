import fs from "node:fs";
import path from "node:path";
import type { PrismaClient } from "@prisma/client";
import { expectedError } from "../lib/errors";

export async function createBackup(
  prisma: PrismaClient,
  dataDir: string,
): Promise<{ file: string; sizeBytes: number }> {
  const dir = path.join(dataDir, "backups");
  fs.mkdirSync(dir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const file = path.join(dir, `app-${stamp}.db`);
  await prisma.$executeRawUnsafe(`VACUUM INTO '${file.replace(/'/g, "''")}'`);
  const sizeBytes = fs.statSync(file).size;
  if (sizeBytes <= 0) throw expectedError("Backup file was created but is empty.");
  return { file, sizeBytes };
}

export function listBackups(
  dataDir: string,
): { file: string; sizeBytes: number; modifiedAt: Date }[] {
  const dir = path.join(dataDir, "backups");
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith(".db"))
    .map((f) => {
      const full = path.join(dir, f);
      const st = fs.statSync(full);
      return { file: f, sizeBytes: st.size, modifiedAt: st.mtime };
    })
    .sort((a, b) => b.modifiedAt.getTime() - a.modifiedAt.getTime());
}
