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

declare global {
  interface Window {
    api: {
      checkHealth: () => Promise<HealthResult>;
      invoke: (
        name: string,
        payload?: Record<string, unknown>,
        token?: string,
      ) => Promise<RpcEnvelope>;
    };
  }
}

export {};
