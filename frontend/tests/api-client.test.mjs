import { test } from "node:test";
import assert from "node:assert/strict";
import { createApiClient, LocalApiError } from "../lib/api-client.mjs";
const response = (status, body = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
test("a backend restart renews an expired cookie once and retries the original read", async () => {
  const calls = [];
  const queue = [
    response(401),
    response(200),
    response(200, { rules: ["actual"] }),
  ];
  const get = createApiClient("http://localhost:8000", async (url, options) => {
    calls.push({ url, ...options });
    return queue.shift();
  });
  assert.deepEqual(await get("permissions"), { rules: ["actual"] });
  assert.deepEqual(
    calls.map((call) => [call.url.split("/").at(-1), call.method || "GET"]),
    [
      ["permissions", "GET"],
      ["bootstrap", "POST"],
      ["permissions", "GET"],
    ],
  );
  assert.ok(
    calls.every(
      (call) =>
        call.credentials === "include" && call.signal instanceof AbortSignal,
    ),
  );
});
test("missing operations routes identify a stale backend and never fabricate records", async () => {
  let calls = 0;
  const get = createApiClient("http://localhost:8000", async () => {
    calls++;
    return response(404);
  });
  await assert.rejects(
    get("usage"),
    (error) =>
      error instanceof LocalApiError &&
      error.status === 404 &&
      error.message.includes("Restart ./scripts/dev.sh"),
  );
  assert.equal(calls, 1);
});
test("renewal denied by origin policy stops without repeatedly retrying", async () => {
  const queue = [response(401), response(403)];
  let calls = 0;
  const get = createApiClient("http://localhost:8000", async () => {
    calls++;
    return queue.shift();
  });
  await assert.rejects(
    get("permissions"),
    (error) => error.status === 403 && error.message.includes("FENNVOX_ORIGIN"),
  );
  assert.equal(calls, 2);
});
test("timeouts and offline transport remain distinct recoverable failures", async () => {
  const timeout = createApiClient("http://localhost:8000", async () => {
    throw new DOMException("bounded timeout", "TimeoutError");
  });
  await assert.rejects(timeout("usage"), /too long/);
  const offline = createApiClient("http://localhost:8000", async () => {
    throw new TypeError("fetch failed");
  });
  await assert.rejects(offline("usage"), /Cannot reach the local backend/);
});
test("invalid server JSON is rejected instead of entering the records UI", async () => {
  const get = createApiClient(
    "http://localhost:8000",
    async () => new Response("invalid", { status: 200 }),
  );
  await assert.rejects(get("usage"), /invalid response/);
});
test("writes renew once, resend the same body and keep their own timeout", async () => {
  const calls = [];
  const queue = [response(401), response(200), response(200, { saved: true })];
  const send = createApiClient("http://localhost:8000", async (url, options) => {
    calls.push({ url, ...options });
    return queue.shift();
  });
  const body = { rules: { create_ticket: false } };
  assert.deepEqual(await send("permissions", { method: "PATCH", body }), {
    saved: true,
  });
  assert.deepEqual(
    calls.map((call) => [call.method, call.body]),
    [
      ["PATCH", JSON.stringify(body)],
      ["POST", undefined],
      ["PATCH", JSON.stringify(body)],
    ],
  );
  assert.equal(calls[2].headers["Content-Type"], "application/json");
});
test("server explanations are shown, while crashes and validation stay generic", async () => {
  const fail = (status, detail) =>
    createApiClient("http://localhost:8000", async () =>
      response(status, { detail }),
    )("agent-assets");
  await assert.rejects(fail(404, "Session not found"), /^LocalApiError: Session not found$/);
  await assert.rejects(fail(503, "Add GROQ_API_KEY"), /Add GROQ_API_KEY/);
  await assert.rejects(fail(500, "Internal server error"), /could not read local records/);
  await assert.rejects(fail(422, [{ loc: ["body"] }]), /missing or invalid/);
});
