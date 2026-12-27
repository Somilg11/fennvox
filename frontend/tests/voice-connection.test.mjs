import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import ts from "typescript";
import { callProblem, cleanPhone, mediaProblem } from "../lib/voice-connection.mjs";
import { VOICE_LANGUAGES } from "../lib/voice-language.mjs";

test("every failure becomes a code the call page can explain", () => {
  assert.equal(mediaProblem(new DOMException("raw browser text", "NotAllowedError")), "mic_blocked");
  assert.equal(mediaProblem(new DOMException("raw browser text", "SecurityError")), "insecure");
  assert.equal(mediaProblem(Object.assign(new Error("x"), { name: "LocalApiError" })), "offline");
  assert.equal(mediaProblem("odd"), "dropped");
  for (const code of ["time_limit", "visitor_limit", "daily_limit"]) assert.equal(callProblem(code), code);
  assert.equal(callProblem("TimeoutError"), "retry");
});
test("phone numbers are accepted the way people write them", () => {
  assert.equal(cleanPhone("+91 98765-43210"), "+919876543210");
  assert.equal(cleanPhone("(098) 7654 3210"), "09876543210");
  for (const bad of ["", "12345", "98765abc10", "+", "1".repeat(16)]) assert.equal(cleanPhone(bad), null);
});
test("every language has the same complete set of messages", () => {
  const source = fs.readFileSync(new URL("../lib/call-text.ts", import.meta.url), "utf8");
  const exports = {};
  new Function("exports", ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText)(exports);
  const shape = (value) => (typeof value === "string" ? Boolean(value) : Object.entries(value).map(([key, item]) => [key, shape(item)]).sort());
  const languages = VOICE_LANGUAGES.map((item) => shape(exports.CALL_TEXT[item.value]));
  assert.deepEqual(languages[1], languages[0]);
  assert.deepEqual(languages[2], languages[0]);
});
