import { test } from "node:test";
import assert from "node:assert/strict";
import { languageOptions, selectedLanguage, voiceSocketUrl } from "../lib/voice-language.mjs";
test("language selection negotiates advertised languages before session creation", () => {
  const health = { language: "hi-IN", languages: ["en-IN", "hi-IN", "hinglish"] };
  assert.equal(selectedLanguage(health), "hi-IN");
  assert.equal(selectedLanguage(health, "hinglish"), "hinglish");
  assert.equal(new URL(voiceSocketUrl("https://voice.example", "hinglish")).protocol, "wss:");
  assert.equal(new URL(voiceSocketUrl("http://localhost:8000", "hi-IN")).searchParams.get("language"), "hi-IN");
});
test("local speech does not advertise unsupported languages or silently downgrade requests", () => {
  assert.deepEqual(languageOptions(null).map((row) => row.value), ["en-IN"]);
  assert.throws(() => selectedLanguage({ languages: ["en-IN"] }, "hi-IN"), /does not support/);
  assert.throws(() => voiceSocketUrl("http://localhost:8000", "invalid"), /Unsupported/);
});
test("default browser upgrades use the frontend origin while explicit API overrides stay direct", () => {
  assert.equal(voiceSocketUrl("http://localhost:3000", "hi-IN"), "ws://localhost:3000/ws?language=hi-IN");
  assert.equal(voiceSocketUrl("https://voice.example", "hinglish"), "wss://voice.example/ws?language=hinglish");
  assert.equal(voiceSocketUrl("http://localhost:3000", "en-IN", "http://localhost:8000"), "ws://localhost:8000/ws?language=en-IN");
  assert.equal(voiceSocketUrl("https://app.example", "hi-IN", "https://api.example"), "wss://api.example/ws?language=hi-IN");
});
test("Next WebSocket rewrite has a fixed loopback destination and retains incoming query parameters", async () => {
  const { default: config } = await import("../next.config.mjs");
  assert.deepEqual(await config.rewrites(), [{ source: "/ws", destination: "http://127.0.0.1:8000/ws" }]);
  const browserUrl = new URL(voiceSocketUrl("http://localhost:3000", "hinglish"));
  assert.equal(browserUrl.searchParams.get("language"), "hinglish");
  assert.equal(new URL((await config.rewrites())[0].destination).search, "");
});
test("custom agent profile travels with the selected language while warehouse remains default",()=>{
  const url=new URL(voiceSocketUrl("http://localhost:3000","hinglish",undefined,"profile-id"));
  assert.equal(url.searchParams.get("agent_asset"),"profile-id");
  assert.equal(url.searchParams.get("language"),"hinglish");
  assert.equal(new URL(voiceSocketUrl("http://localhost:3000","en-IN",undefined,"warehouse")).searchParams.has("agent_asset"),false);
});
