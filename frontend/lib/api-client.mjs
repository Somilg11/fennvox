/** API client for this site: bounded requests, one session cookie and useful errors. */
export class LocalApiError extends Error {
  constructor(message, status = 0) {
    super(message);
    this.name = "LocalApiError";
    this.status = status;
  }
}
export function apiFailure(status) {
  if (status === 401) return "Your sign-in has ended. Sign in again.";
  if (status === 403)
    return "This address is not allowed. Add it to FENNVOX_ORIGIN in .env, then restart.";
  if (status >= 500)
    return "The server could not read its records. Try again, or check its terminal.";
  return `The request failed (${status}).`;
}
/** Prefer the server's own explanation, except where local setup advice is more useful. */
export function failureMessage(status, detail) {
  if (status === 422)
    return "Some details are missing or invalid. Check the fields and try again.";
  const specific =
    typeof detail === "string" && detail && detail !== "Not Found";
  // Only a wrong address needs setup advice. Any other refusal explains itself.
  const setup = status === 403 && ["Invalid origin", "Local laptop access only"].includes(detail);
  if (specific && !setup && ![401, 500].includes(status)) return detail;
  return apiFailure(status);
}
async function failure(response) {
  const body = await response.json().catch(() => null);
  return new LocalApiError(
    failureMessage(response.status, body?.detail),
    response.status,
  );
}
export function createApiClient(fetcher = globalThis.fetch) {
  async function request(path, { method = "GET", body, timeout = 10000 } = {}) {
    try {
      return await fetcher(`/api/${path}`, {
        method,
        ...(body === undefined
          ? {}
          : {
              // A file is sent as it is, everything else as JSON.
              ...(body instanceof Blob
                ? { body }
                : {
                    body: JSON.stringify(body),
                    headers: { "Content-Type": "application/json" },
                  }),
            }),
        credentials: "same-origin",
        signal: AbortSignal.timeout(timeout),
      });
    } catch (error) {
      if (error?.name === "TimeoutError" || error?.name === "AbortError")
        throw new LocalApiError(
          "The server took too long to respond. Try again.",
        );
      throw new LocalApiError(
        "Cannot reach the server. Check the connection, then try again.",
      );
    }
  }
  return async function send(path, options) {
    const response = await request(path, options);
    if (!response.ok) throw await failure(response);
    try {
      return await response.json();
    } catch {
      throw new LocalApiError(
        "The server sent an answer this page cannot read. Try again.",
        response.status,
      );
    }
  };
}
