import { test } from "node:test";
import assert from "node:assert/strict";
import { connectionCloseMessage } from "../lib/voice-connection.mjs";
test("abnormal close distinguishes transport failure from protocol rejection", () => {
  assert.match(connectionCloseMessage({ code:1006 }, "WebSocket handshake"), /1006.*browser did not receive a close frame/);
  assert.match(connectionCloseMessage({ code:1008, reason:"Unsupported session language" }), /session language/);
  assert.match(connectionCloseMessage({ code:1013 }), /provider setup is unavailable/);
});
test("close diagnostics bound server-provided reasons and keep the failure phase", () => {
  const message = connectionCloseMessage({code:1011,reason:"x".repeat(300)+"\n"}, "active session");
  assert.match(message,/active session \(1011/);
  assert.ok(!message.includes("x".repeat(161)));
  assert.ok(!message.includes("\n"));
});
