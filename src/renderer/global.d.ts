export interface HealthResult {
  status: "ok" | "error";
  latencyMs: number;
  detail?: string;
  userMessage?: string;
}

export interface RpcEnvelope {
  ok: boolean;
  result?: unknown;
  status?: number;
  userMessage?: string;
}

export interface PrintCopyRequest {
  id: "cashier" | "customer";
  html: string;
  silent?: boolean;
  deviceName?: string;
}

export interface PrintCopyResultView {
  id: "cashier" | "customer";
  ok: boolean;
  failureReason?: string;
}

declare global {
  interface Window {
    api: {
      checkHealth: () => Promise<HealthResult>;
      invoke: (
        name: string,
        payload?: Record<string, unknown>,
        token?: string,
      ) => Promise<RpcEnvelope>;
      printReceipt: (input: { copies: PrintCopyRequest[] }) => Promise<{
        results: PrintCopyResultView[];
      }>;
    };
  }
}

export {};
