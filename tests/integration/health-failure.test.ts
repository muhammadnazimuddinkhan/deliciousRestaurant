import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { PrismaClient } from "@prisma/client";
import { createApp, startServer, type RunningServer } from "../../server/app";

let server: RunningServer;
let prisma: PrismaClient;

beforeEach(async () => {
  const bogusPath = path.join(os.tmpdir(), "delicious-missing-dir-xyz", "nope.db");
  prisma = new PrismaClient({ datasources: { db: { url: `file:${bogusPath}` } } });
  server = await startServer(createApp({ prisma }));
});

afterEach(async () => {
  await server?.close().catch(() => undefined);
  await prisma?.$disconnect().catch(() => undefined);
});

describe("GET /health failure path", () => {
  it("returns specific failure payload without crashing", async () => {
    let body: { status?: string; userMessage?: string; detail?: string } = {};
    try {
      const res = await fetch(`http://127.0.0.1:${server.port}/health`);
      body = (await res.json()) as typeof body;
      expect(res.status).toBe(503);
    } catch {
      throw new Error("health endpoint should return structured JSON error, not hang or crash");
    }
    expect(body.status).toBe("error");
    expect(body.userMessage).toContain("database");
    expect(body.detail).toBeTruthy();
  }, 30000);

  it("process stays alive after failure", async () => {
    await fetch(`http://127.0.0.1:${server.port}/health`).catch(() => undefined);
    const res2 = await fetch(`http://127.0.0.1:${server.port}/health`);
    expect([503]).toContain(res2.status);
  }, 30000);
});
