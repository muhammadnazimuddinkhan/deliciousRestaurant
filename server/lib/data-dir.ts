import fs from "node:fs";
import path from "node:path";
import { expectedError } from "./errors";

export function resolveDataDir(explicit?: string): string {
  const dir = explicit ?? process.env.APP_DATA_DIR;
  if (!dir) {
    throw expectedError(
      "Application data location is not configured.",
      "resolveDataDir requires APP_DATA_DIR or an explicit directory",
    );
  }
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

export function databaseFileUrl(dataDir: string): string {
  return `file:${path.join(dataDir, "app.db")}`;
}
