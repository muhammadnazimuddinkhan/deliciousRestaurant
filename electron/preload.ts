import { contextBridge, ipcRenderer } from "electron";

const api = {
  checkHealth: (): Promise<unknown> => ipcRenderer.invoke("health:check"),
  invoke: (
    name: string,
    payload?: Record<string, unknown>,
    token?: string,
  ): Promise<{ ok: boolean; result?: unknown; status?: number; userMessage?: string }> =>
    ipcRenderer.invoke("rpc", { name, payload, token }),
  printReceipt: (input: {
    copies: {
      id: "cashier" | "customer";
      html: string;
      silent?: boolean;
      deviceName?: string;
    }[];
  }): Promise<{ results: { id: "cashier" | "customer"; ok: boolean; failureReason?: string }[] }> =>
    ipcRenderer.invoke("receipt:print", input),
};

export type Api = typeof api;

contextBridge.exposeInMainWorld("api", api);
