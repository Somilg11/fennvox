/** Every way a call can fail, as a code. The call page says it in the caller's language. */
const MEDIA = {
  NotAllowedError: "mic_blocked",
  NotFoundError: "mic_missing",
  NotReadableError: "mic_busy",
  SecurityError: "insecure",
};
export function mediaProblem(error) {
  return MEDIA[error?.name] ?? (error?.name === "LocalApiError" ? "offline" : "dropped");
}
/** Spaces and dashes are how people write numbers; the server wants digits only. */
export function cleanPhone(value) {
  const phone = value.replace(/[\s().-]/g, "");
  return /^\+?[0-9]{10,15}$/.test(phone) ? phone : null;
}
/** Server codes for a failed turn are exception names; the caller only needs to try again. */
export function callProblem(code) {
  return ["not_ready", "time_limit", "visitor_limit", "daily_limit", "caller"].includes(code) ? code : "retry";
}
