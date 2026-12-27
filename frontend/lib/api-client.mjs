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
/** Prefer the server's own explanation, except where local setup advice is more useful. */
export function failureMessage(status, detail) {
  if (status === 422)
    return "Some details are missing or invalid. Check the fields and try again.";
  const specific =
    typeof detail === "string" && detail && detail !== "Not Found";
  if (specific && ![401, 403, 500].includes(status)) return detail;
  return apiFailure(status);
}
async function failure(response) {
  const body = await response.json().catch(() => null);
  return new LocalApiError(
    failureMessage(response.status, body?.detail),
    response.status,
  );
}
export function createApiClient(base, fetcher = globalThis.fetch) {
  let authorization = null;
  async function request(path, { method = "GET", body, timeout = 10000 } = {}) {
    try {
      return await fetcher(`${base}/api/${path}`, {
        method,
        ...(body === undefined
          ? {}
          : {
              body: JSON.stringify(body),
              headers: { "Content-Type": "application/json" },
            }),
        credentials: "include",
        signal: AbortSignal.timeout(timeout),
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
  // A 401 is refused before any work happens, so repeating a write after renewal is safe.
  return async function send(path, options) {
    let response = await request(path, options);
    if (response.status === 401) {
      if (!authorization)
        authorization = renew().finally(() => {
          authorization = null;
        });
      await authorization;
      response = await request(path, options);
    }
    if (!response.ok) throw await failure(response);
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
