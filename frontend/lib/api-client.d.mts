export class LocalApiError extends Error {
  status: number;
  constructor(message: string, status?: number);
}
export function apiFailure(status: number): string;
export function createApiClient(
  base: string,
  fetcher?: typeof fetch,
): (path: string) => Promise<unknown>;
