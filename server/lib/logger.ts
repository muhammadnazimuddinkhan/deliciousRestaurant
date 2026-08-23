import type { PrismaClient } from "@prisma/client";

export type Severity = "DEBUG" | "INFO" | "WARN" | "ERROR" | "FATAL";
const ORDER: Record<Severity, number> = { DEBUG: 0, INFO: 1, WARN: 2, ERROR: 3, FATAL: 4 };
const SECRET_KEY = /(password|passwd|secret|token|credential|apikey|api_key)/i;

export function redact<T>(value: T): T {
  if (Array.isArray(value)) return value.map((v) => redact(v)) as unknown as T;
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = SECRET_KEY.test(k) ? "[REDACTED]" : redact(v);
    }
    return out as unknown as T;
  }
  return value;
}

interface BufferedEntry {
  severity: Severity;
  message: string;
  context?: Record<string, unknown>;
  at: Date;
}

export class Logger {
  private prisma: PrismaClient | null = null;
  private minSeverity: Severity = "INFO";
  private buffer: BufferedEntry[] = [];

  attach(prisma: PrismaClient, level?: Severity): void {
    this.prisma = prisma;
    if (level) this.minSeverity = level;
    const pending = [...this.buffer];
    this.buffer = [];
    for (const e of pending) void this.log(e.severity, e.message, e.context, e.at);
  }

  setLevel(level: Severity): void {
    if (ORDER[level] !== undefined) this.minSeverity = level;
  }

  debug(message: string, context?: Record<string, unknown>) {
    return this.log("DEBUG", message, context);
  }
  info(message: string, context?: Record<string, unknown>) {
    return this.log("INFO", message, context);
  }
  warn(message: string, context?: Record<string, unknown>) {
    return this.log("WARN", message, context);
  }
  error(message: string, context?: Record<string, unknown>) {
    return this.log("ERROR", message, context);
  }
  fatal(message: string, context?: Record<string, unknown>) {
    return this.log("FATAL", message, context);
  }

  async log(
    severity: Severity,
    message: string,
    context?: Record<string, unknown>,
    at: Date = new Date(),
  ): Promise<void> {
    if (ORDER[severity] < ORDER[this.minSeverity]) return;
    const safe = redact(context ?? {});
    if (!this.prisma) {
      this.buffer.push({ severity, message, context: safe, at });
      return;
    }
    try {
      await this.prisma.logEntry.create({
        data: {
          timestamp: at,
          severity,
          message,
          context: Object.keys(safe).length ? JSON.stringify(safe) : null,
        },
      });
    } catch {
      console.error(`[logger-drop] ${severity} ${message}`);
    }
  }

  pendingCount(): number {
    return this.buffer.length;
  }
}

export const logger = new Logger();
