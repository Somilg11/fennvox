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
/** Browser media failures use terse names; explain what the person can do about each. */
export function mediaErrorMessage(error, stage) {
  if (stage === "microphone permission") {
    const messages = {
      NotAllowedError:
        "Microphone access is blocked. Allow it in the browser's site settings, or start a text session.",
      NotFoundError:
        "No microphone was found. Connect one, or start a text session.",
      NotReadableError:
        "The microphone is in use by another application. Close it and try again.",
      SecurityError:
        "The microphone needs a secure page. Open http://localhost:3000 or use HTTPS, or start a text session.",
    };
    if (messages[error?.name]) return messages[error.name];
  }
  return `${stage}: ${error instanceof Error && error.message ? error.message : "Audio unavailable"}`;
}
