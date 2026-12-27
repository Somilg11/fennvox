import { test } from "node:test";
import assert from "node:assert/strict";
import { languageOptions, selectedLanguage, voiceSocketUrl } from "../lib/voice-language.mjs";
test("language selection negotiates advertised languages before session creation", () => {
  const health = { language: "hi-IN", languages: ["en-IN", "hi-IN", "hinglish"] };
  assert.equal(selectedLanguage(health), "hi-IN");
  assert.equal(selectedLanguage(health, "hinglish"), "hinglish");
  assert.equal(new URL(voiceSocketUrl("https://voice.example", "hinglish", "acme-1")).protocol, "wss:");
  assert.equal(new URL(voiceSocketUrl("http://localhost:8000", "hi-IN", "acme-1")).searchParams.get("language"), "hi-IN");
});
test("local speech does not advertise unsupported languages or silently downgrade requests", () => {
  assert.deepEqual(languageOptions(null).map((row) => row.value), ["en-IN"]);
  assert.throws(() => selectedLanguage({ languages: ["en-IN"] }, "hi-IN"), /does not support/);
  assert.throws(() => voiceSocketUrl("http://localhost:8000", "invalid", "acme-1"), /Unsupported/);
});
test("calls use the page's own address and carry the company", () => {
  assert.equal(voiceSocketUrl("http://localhost:3000", "hi-IN", "acme-1"), "ws://localhost:3000/ws?language=hi-IN&company=acme-1");
  assert.equal(voiceSocketUrl("https://voice.example", "hinglish", "a&b"), "wss://voice.example/ws?language=hinglish&company=a%26b");
});
test("calls and data reach one fixed private backend", async () => {
  const { default: config } = await import("../next.config.mjs");
  assert.deepEqual(await config.rewrites(), [
    { source: "/ws", destination: "http://127.0.0.1:8000/ws" },
    { source: "/api/:path*", destination: "http://127.0.0.1:8000/api/:path*" },
  ]);
});
