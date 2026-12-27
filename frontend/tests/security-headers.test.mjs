import { test } from "node:test";
import assert from "node:assert/strict";
import { securityHeaders } from "../lib/security-headers.mjs";
const read = (options) =>
  Object.fromEntries(securityHeaders(options).map((row) => [row.key, row.value]));
test("production policy blocks eval, framing and plugins but allows the local engine", () => {
  const headers = read();
  const policy = headers["Content-Security-Policy"];
  assert.doesNotMatch(policy, /unsafe-eval/);
  assert.match(policy, /frame-ancestors 'none'/);
  assert.match(policy, /object-src 'none'/);
  assert.match(
    policy,
    /connect-src 'self' http:\/\/localhost:8000 ws:\/\/localhost:8000 ws:\/\/localhost:3000/,
  );
  assert.match(headers["Permissions-Policy"], /microphone=\(self\)/);
  assert.equal(headers["Strict-Transport-Security"], undefined);
});
test("HTTPS deployments use secure sockets and HSTS; development may evaluate modules", () => {
  const headers = read({
    api: "https://api.example.com/base",
    site: "https://example.com",
    development: true,
  });
  const policy = headers["Content-Security-Policy"];
  assert.match(policy, /https:\/\/api\.example\.com wss:\/\/api\.example\.com wss:\/\/example\.com/);
  assert.match(policy, /unsafe-eval/);
  assert.match(headers["Strict-Transport-Security"], /max-age/);
});
