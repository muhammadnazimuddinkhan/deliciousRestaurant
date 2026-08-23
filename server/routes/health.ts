import { Router } from "express";
import type { PrismaClient } from "@prisma/client";
import { normalizeError } from "../lib/errors";

export interface HealthResult {
  status: "ok" | "error";
  latencyMs: number;
  detail?: string;
  userMessage?: string;
}

export function healthRouter(prisma: PrismaClient): Router {
  const router = Router();

  router.get("/health", async (_req, res) => {
    const started = Date.now();
    try {
      await prisma.$queryRaw`SELECT 1`;
      res.json({ status: "ok", latencyMs: Date.now() - started } satisfies HealthResult);
    } catch (err) {
      const e = normalizeError(err);
      res.status(503).json({
        status: "error",
        latencyMs: Date.now() - started,
        detail: e.detail,
        userMessage:
          "The local database is not responding. Restart the application; if the problem persists, contact support.",
      } satisfies HealthResult);
    }
  });

  return router;
}
