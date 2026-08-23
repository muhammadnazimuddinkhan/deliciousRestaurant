import express, { type Express, type NextFunction, type Request, type Response } from "express";
import type { PrismaClient } from "@prisma/client";
import { healthRouter } from "./routes/health";
import { logger } from "./lib/logger";
import { normalizeError } from "./lib/errors";

export interface AppDeps {
  prisma: PrismaClient;
}

export function createApp({ prisma }: AppDeps): Express {
  const app = express();
  app.disable("x-powered-by");
  app.use(express.json());

  app.use("/", healthRouter(prisma));

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    const e = normalizeError(err);
    void logger.log(e.kind === "expected" ? "WARN" : "ERROR", e.userMessage, { detail: e.detail });
    const status = e.kind === "expected" ? 400 : 500;
    res.status(status).json({ userMessage: e.userMessage });
  });

  return app;
}

export interface RunningServer {
  port: number;
  close(): Promise<void>;
}

export function startServer(app: Express): Promise<RunningServer> {
  return new Promise((resolve, reject) => {
    const server = app.listen(0, "127.0.0.1", () => {
      const address = server.address();
      if (!address || typeof address === "string") return reject(new Error("no address"));
      resolve({
        port: address.port,
        close: () => new Promise<void>((res, rej) => server.close((e) => (e ? rej(e) : res()))),
      });
    });
    server.on("error", reject);
  });
}
