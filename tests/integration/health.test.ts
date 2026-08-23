import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { PrismaClient } from "@prisma/client";
import { createApp, startServer, type RunningServer } from "../../server/app";
import { healthRouter } from "../../server/routes/health";

let dataDir: string;
let prisma: PrismaClient;
let server: RunningServer;

beforeEach(async () => {
  dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "delicious-health-"));
  prisma = new PrismaClient({
    datasources: { db: { url: `file:${path.join(dataDir, "app.db")}` } },
  });
  await prisma.$connect();
  server = await startServer(createApp({ prisma }));
});

afterEach(async () => {
  await server?.close().catch(() => undefined);
  await prisma?.$disconnect();
  fs.rmSync(dataDir, { recursive: true, force: true });
});

describe("GET /health", () => {
  it("returns ok within latency budget when store reachable", async () => {
    const res = await fetch(`http://127.0.0.1:${server.port}/health`);
    expect(res.status).toBe(200);
    const body = (await res.json()) as { status: string; latencyMs: number };
    expect(body.status).toBe("ok");
    expect(body.latencyMs).toBeLessThan(2000);
  }, 20000);

  it("exposes router directly", async () => {
    expect(typeof healthRouter).toBe("function");
  }, 10000);
});
