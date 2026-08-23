let token: string | null = null;
export const setToken = (t: string | null) => (token = t);
export const getToken = () => token;

export async function rpc<T>(name: string, payload?: Record<string, unknown>): Promise<T> {
  const res = await window.api.invoke(name, payload, token ?? undefined);
  if (!res.ok) throw new Error(res.userMessage ?? "Operation failed.");
  return res.result as T;
}
