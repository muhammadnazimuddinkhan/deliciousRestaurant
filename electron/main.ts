import { app, BrowserWindow, dialog, ipcMain } from "electron";
import path from "node:path";
import { PrismaClient } from "@prisma/client";
import { createApp, startServer, type RunningServer } from "../server/app";
import { ensureSchema } from "../server/services/db-init.service";
import { loadConfig, type AppConfig } from "../server/services/config.service";
import { databaseFileUrl, resolveDataDir } from "../server/lib/data-dir";
import { logger } from "../server/lib/logger";
import { dispatch, RpcError } from "../server/rpc";
import { printReceipts, validatePrintInput } from "./print";

const VITE_DEV_SERVER_URL = process.env.VITE_DEV_SERVER_URL;

let mainWindow: BrowserWindow | null = null;
let prisma: PrismaClient | null = null;
let server: RunningServer | null = null;
let config: AppConfig = { windowWidth: 1200, windowHeight: 800, logLevel: "INFO" };
let dataDir: string;

export function evaluateSingleInstance(hasLock: boolean): "primary" | "secondary" {
  return hasLock ? "primary" : "secondary";
}

export function currentDataDir(): string {
  return resolveDataDir(process.env.APP_DATA_DIR ?? app.getPath("userData"));
}

async function bootstrap(): Promise<void> {
  dataDir = currentDataDir();
  await logger.info("Startup sequence started", { dataDir });
  prisma = new PrismaClient({ datasources: { db: { url: databaseFileUrl(dataDir) } } });
  await prisma.$connect();
  const init = await ensureSchema(prisma);
  logger.attach(prisma, config.logLevel);
  config = await loadConfig(prisma, logger);
  logger.setLevel(config.logLevel);
  server = await startServer(createApp({ prisma }));
  registerIpc();
  await logger.info("Backend services started", { port: server.port, schema: init.status });
}

function registerIpc(): void {
  if (!server) return;
  ipcMain.handle(
    "rpc",
    async (
      _event,
      envelope: { name: string; payload?: Record<string, unknown>; token?: string },
    ) => {
      try {
        const result = await dispatch(
          { prisma: prisma!, dataDir },
          envelope.name,
          envelope.payload ?? {},
          envelope.token,
        );
        return { ok: true, result };
      } catch (err) {
        const status =
          err instanceof RpcError
            ? err.status
            : err instanceof Error && (err as { kind?: string }).kind === "expected"
              ? 400
              : 500;
        const message = err instanceof Error ? err.message : "Unexpected failure.";
        if (status >= 500)
          await logger.error("RPC failure", {
            name: envelope?.name,
            detail: err instanceof Error ? err.stack : String(err),
          });
        return { ok: false, status, userMessage: message };
      }
    },
  );

  ipcMain.handle("health:check", async () => {
    try {
      const res = await fetch(`http://127.0.0.1:${server!.port}/health`);
      return (await res.json()) as unknown;
    } catch (err) {
      await logger.error("Health check IPC failed", { detail: String(err) });
      return {
        status: "error",
        latencyMs: -1,
        userMessage: "Internal services are unreachable. Please restart the application.",
      };
    }
  });

  ipcMain.handle("receipt:print", async (_event, input: unknown) => {
    try {
      const copies = validatePrintInput(input);
      const results = await printReceipts(copies);
      return { results };
    } catch (err) {
      const message = err instanceof Error ? err.message : "Printing failed.";
      await logger.error("receipt:print failed", { detail: message });
      throw err;
    }
  });
}

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: config.windowWidth,
    height: config.windowHeight,
    minWidth: 800,
    minHeight: 600,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });
  void logger.info("Main window created");
  if (VITE_DEV_SERVER_URL) {
    void mainWindow.loadURL(VITE_DEV_SERVER_URL);
    mainWindow.webContents.openDevTools({ mode: "detach" });
  } else {
    void mainWindow.loadFile(path.join(__dirname, "..", "..", "dist", "index.html"));
  }
  mainWindow.once("ready-to-show", () => mainWindow?.show());
  mainWindow.on("closed", () => {
    mainWindow = null;
  });
}

function setupAppLifecycle(): void {
  if (evaluateSingleInstance(app.requestSingleInstanceLock()) === "secondary") {
    app.whenReady().then(() => {
      dialog.showMessageBoxSync({
        type: "info",
        message: "Delicious Restaurant is already running.",
        buttons: ["OK"],
      });
      app.quit();
    });
    return;
  }
  app.on("second-instance", () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(async () => {
    try {
      await bootstrap();
      createWindow();
    } catch (err) {
      const detail = err instanceof Error ? (err.stack ?? err.message) : String(err);
      logger.fatal("Fatal startup failure", { detail }).catch(() => undefined);
      dialog.showMessageBoxSync({
        type: "error",
        message: "The application failed to start. Check the logs and try again.",
        buttons: ["OK"],
      });
      app.quit();
    }
  });

  app.on("window-all-closed", () => {
    app.quit();
  });

  app.on("before-quit", async (event) => {
    event.preventDefault();
    try {
      await logger.info("Graceful shutdown started");
      await server?.close();
      await prisma?.$disconnect();
    } catch (err) {
      console.error("shutdown error", err);
    } finally {
      app.exit(0);
    }
  });
}

if (!process.env.VITEST && !process.env.PLAYWRIGHT_IMPORT_ONLY) {
  setupAppLifecycle();
}
