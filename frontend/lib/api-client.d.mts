export class LocalApiError extends Error {
  status: number;
  constructor(message: string, status?: number);
}
export function apiFailure(status: number): string;
export function failureMessage(status: number, detail?: unknown): string;
export type ApiOptions = {
  method?: "GET" | "POST" | "PATCH" | "DELETE";
  body?: unknown;
  timeout?: number;
};
export function createApiClient(
  base: string,
  fetcher?: typeof fetch,
): (path: string, options?: ApiOptions) => Promise<unknown>;
