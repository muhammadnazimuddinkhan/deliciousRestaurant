import type { PrismaClient } from "@prisma/client";
import { Logger, type Severity } from "../lib/logger";

export interface AppConfig {
  windowWidth: number;
  windowHeight: number;
  logLevel: Severity;
}

export const CONFIG_DEFAULTS: AppConfig = {
  windowWidth: 1200,
  windowHeight: 800,
  logLevel: "INFO",
};

const LEVELS: Severity[] = ["DEBUG", "INFO", "WARN", "ERROR", "FATAL"];
const INT_KEYS = ["windowWidth", "windowHeight"] as const;

interface Row {
  key: string;
  value: string | null;
  description?: string;
  isSensitive?: boolean;
}

export function parseConfig(rows: Row[]): { config: AppConfig; warnings: string[] } {
  const warnings: string[] = [];
  const map = new Map(rows.map((r) => [r.key, r.value]));
  const readInt = (key: (typeof INT_KEYS)[number], fallback: number): number => {
    const raw = map.get(key);
    if (raw === undefined || raw === null || raw === "") return fallback;
    const n = Number.parseInt(raw, 10);
    if (!Number.isFinite(n) || n < 200 || n > 10000) {
      warnings.push(`Invalid ${key} value "${raw}", using default ${fallback}`);
      return fallback;
    }
    return n;
  };
  const levelRaw = map.get("logLevel");
  let logLevel: Severity = "INFO";
  if (levelRaw !== undefined && levelRaw !== null && levelRaw !== "") {
    const upper = String(levelRaw).toUpperCase();
    if (LEVELS.includes(upper as Severity)) logLevel = upper as Severity;
    else warnings.push(`Invalid logLevel value "${levelRaw}", using default INFO`);
  }
  return {
    config: {
      windowWidth: readInt("windowWidth", 1200),
      windowHeight: readInt("windowHeight", 800),
      logLevel,
    },
    warnings,
  };
}

export async function loadConfig(prisma: PrismaClient, log: Logger): Promise<AppConfig> {
  const rows = await prisma.applicationSetting.findMany();
  const seeded = seedDefaults(rows);
  if (seeded.length > 0) {
    await prisma.$transaction(
      seeded.map((s) =>
        prisma.applicationSetting.upsert({ where: { key: s.key }, update: {}, create: s }),
      ),
    );
  }
  const { config, warnings } = parseConfig(rows);
  for (const w of warnings) await log.warn(w);
  return config;
}

function seedDefaults(
  rows: Row[],
): { key: string; value: string | null; description: string; isSensitive: boolean }[] {
  const existing = new Set(rows.map((r) => r.key));
  const wanted: [string, string][] = [
    ["windowWidth", String(CONFIG_DEFAULTS.windowWidth)],
    ["windowHeight", String(CONFIG_DEFAULTS.windowHeight)],
    ["logLevel", CONFIG_DEFAULTS.logLevel],
  ];
  return wanted
    .filter(([k]) => !existing.has(k))
    .map(([k, v]) => ({ key: k, value: v, description: `${k} setting`, isSensitive: false }));
}
