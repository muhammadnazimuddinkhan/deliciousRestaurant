import { BrowserWindow } from "electron";

export interface PrintCopyInput {
  id: "cashier" | "customer";
  html: string;
  silent?: boolean;
  deviceName?: string;
}

export interface PrintCopyResult {
  id: "cashier" | "customer";
  ok: boolean;
  failureReason?: string;
}

export function validatePrintInput(input: unknown): PrintCopyInput[] {
  const i = input as { copies?: unknown };
  if (!i || !Array.isArray(i.copies) || i.copies.length === 0) {
    throw new Error("Invalid print request: copies array is required.");
  }
  return i.copies.map((c) => {
    const copy = c as { id?: unknown; html?: unknown; silent?: unknown; deviceName?: unknown };
    if (copy?.id !== "cashier" && copy?.id !== "customer") {
      throw new Error("Invalid print request: copy id must be 'cashier' or 'customer'.");
    }
    if (typeof copy.html !== "string" || copy.html.trim().length === 0) {
      throw new Error("Invalid print request: copy html is required.");
    }
    if (copy.silent !== undefined && typeof copy.silent !== "boolean") {
      throw new Error("Invalid print request: silent must be a boolean.");
    }
    if (copy.deviceName !== undefined && typeof copy.deviceName !== "string") {
      throw new Error("Invalid print request: deviceName must be a string.");
    }
    return {
      id: copy.id,
      html: copy.html,
      ...(typeof copy.silent === "boolean" ? { silent: copy.silent } : {}),
      ...(typeof copy.deviceName === "string" ? { deviceName: copy.deviceName } : {}),
    };
  });
}

export interface PrintHost {
  loadUrl(url: string): Promise<void>;
  print(
    options: { silent: boolean; deviceName?: string },
    cb: (ok: boolean, failure?: string) => void,
  ): void;
  destroy(): void;
}

export async function printCopiesSequentially(
  copies: PrintCopyInput[],
  host: PrintHost,
): Promise<PrintCopyResult[]> {
  const results: PrintCopyResult[] = [];
  for (const copy of copies) {
    const url = `data:text/html;charset=utf-8,${encodeURIComponent(copy.html)}`;
    await host.loadUrl(url);
    const outcome = await new Promise<{ ok: boolean; failure?: string }>((resolve) => {
      host.print({ silent: copy.silent ?? false, deviceName: copy.deviceName }, (ok, failure) =>
        resolve(ok ? { ok: true } : { ok: false, failure: failure ?? "print job failed" }),
      );
    });
    results.push({
      id: copy.id,
      ok: outcome.ok,
      ...(outcome.ok ? {} : { failureReason: outcome.failure }),
    });
  }
  return results;
}

export async function printReceipts(copies: PrintCopyInput[]): Promise<PrintCopyResult[]> {
  const win = new BrowserWindow({
    show: false,
    webPreferences: { sandbox: true },
  });
  try {
    return await printCopiesSequentially(copies, {
      loadUrl: (url) => win.loadURL(url),
      print: (options, cb) => win.webContents.print(options, (ok, failure) => cb(ok, failure)),
      destroy: () => win.destroy(),
    });
  } finally {
    win.destroy();
  }
}
