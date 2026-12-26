/** Browser-safe diagnostics contain no cookies, headers or credentials. */
export function connectionCloseMessage(event, stage = "handshake") {
  const code = Number(event.code) || 1006;
  const reason = String(event.reason || "").replace(/[\r\n]/g, " ").slice(0, 160);
  const hint = code === 1008 ? "Check the session language, Origin, authorization cookie and session limit."
    : code === 1013 ? "Speech or provider setup is unavailable. Check backend readiness."
    : code === 1006 ? "The browser did not receive a close frame. Check backend reachability, localhost IPv4/IPv6 listeners and browser network permissions."
    : "Reconnect to start a fresh session; saved history is retained.";
  return `Connection closed during ${stage} (${code}${reason ? `: ${reason}` : ""}). ${hint}`;
}
