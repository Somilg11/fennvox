/** Private local API client with one cookie renewal, bounded requests and useful errors. */
export class LocalApiError extends Error {
  constructor(message, status = 0) {
    super(message);
    this.name = "LocalApiError";
    this.status = status;
  }
}
export function apiFailure(status) {
  if (status === 404)
    return "This backend does not have the new operations API. Restart ./scripts/dev.sh, then retry.";
  if (status === 401)
    return "Local authorization expired. Reload the playground and retry.";
  if (status === 403)
    return "Local access was denied. Open http://localhost:3000 and check FENNVOX_ORIGIN in .env.";
  if (status >= 500)
    return "The backend could not read local records. Check its terminal for a database or startup error.";
  return `Local API request failed (${status}).`;
}
export function createApiClient(base, fetcher = globalThis.fetch) {
  let authorization = null;
  async function request(path, options = {}) {
    try {
      return await fetcher(`${base}/api/${path}`, {
        ...options,
        credentials: "include",
        signal: AbortSignal.timeout(10000),
      });
    } catch (error) {
      if (error?.name === "TimeoutError" || error?.name === "AbortError")
        throw new LocalApiError(
          "The local backend took too long to respond. Check its terminal, then retry.",
        );
      throw new LocalApiError(
        "Cannot reach the local backend on port 8000. Start ./scripts/dev.sh, then retry.",
      );
    }
  }
  async function renew() {
    const response = await request("bootstrap", { method: "POST" });
    if (!response.ok)
      throw new LocalApiError(apiFailure(response.status), response.status);
  }
  return async function get(path) {
    let response = await request(path);
    if (response.status === 401) {
      if (!authorization)
        authorization = renew().finally(() => {
          authorization = null;
        });
      await authorization;
      response = await request(path);
    }
    if (!response.ok)
      throw new LocalApiError(apiFailure(response.status), response.status);
    try {
      return await response.json();
    } catch {
      throw new LocalApiError(
        "The backend returned an invalid response. Restart it and retry.",
        response.status,
      );
    }
  };
}
