import { test } from "node:test";
import assert from "node:assert/strict";
import { createApiClient, LocalApiError } from "../lib/api-client.mjs";
const response = (status, body = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
test("requests stay on this site, are bounded and carry the session cookie", async () => {
  const calls = [];
  const send = createApiClient(async (url, options) => {
    calls.push({ url, ...options });
    return response(200, { saved: true });
  });
  assert.deepEqual(await send("machines", { method: "POST", body: { name: "Press" } }), { saved: true });
  await send("board");
  assert.deepEqual(
    calls.map((call) => [call.url, call.method, call.body]),
    [["/api/machines", "POST", JSON.stringify({ name: "Press" })], ["/api/board", "GET", undefined]],
  );
  assert.equal(calls[0].headers["Content-Type"], "application/json");
  assert.ok(calls.every((call) => call.credentials === "same-origin" && call.signal instanceof AbortSignal));
});
test("a file is sent untouched", async () => {
  const file = new Blob(["%PDF-"], { type: "application/pdf" });
  const send = createApiClient(async (_, options) => {
    assert.equal(options.body, file);
    assert.equal(options.headers, undefined);
    return response(200);
  });
  await send("machines/manual", { method: "POST", body: file });
});
test("an ended sign-in and a wrong address are told apart, and neither is retried", async () => {
  let calls = 0;
  const fail = (status) => createApiClient(async () => (calls++, response(status)))("board");
  await assert.rejects(fail(401), (error) => error instanceof LocalApiError && error.status === 401);
  await assert.rejects(fail(403), /FENNVOX_ORIGIN/);
  assert.equal(calls, 2);
});
test("timeouts and offline transport remain distinct recoverable failures", async () => {
  const timeout = createApiClient(async () => {
    throw new DOMException("bounded timeout", "TimeoutError");
  });
  await assert.rejects(timeout("usage"), /too long/);
  const offline = createApiClient(async () => {
    throw new TypeError("fetch failed");
  });
  await assert.rejects(offline("usage"), /Cannot reach the server/);
});
test("invalid server JSON is rejected instead of entering the records UI", async () => {
  const get = createApiClient(
    async () => new Response("invalid", { status: 200 }),
  );
  await assert.rejects(get("usage"), /cannot read/);
});
test("server explanations are shown, while crashes and validation stay generic", async () => {
  const fail = (status, detail) =>
    createApiClient(async () =>
      response(status, { detail }),
    )("sessions/any");
  await assert.rejects(fail(404, "Call not found"), /^LocalApiError: Call not found$/);
  await assert.rejects(fail(409, "Already done"), /Already done/);
  await assert.rejects(fail(500, "Internal server error"), /could not read its records/);
  await assert.rejects(fail(422, [{ loc: ["body"] }]), /missing or invalid/);
});
