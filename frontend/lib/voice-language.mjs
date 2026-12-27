/** Language IDs are negotiated before audio starts, not changed during a session. */
export const VOICE_LANGUAGES = [
  { value: "en-IN", label: "English" },
  { value: "hi-IN", label: "हिन्दी · Hindi" },
  { value: "hinglish", label: "Hinglish · हिन्दी + English" },
];
export function languageOptions(health) {
  const allowed = health?.languages ?? ["en-IN"];
  return VOICE_LANGUAGES.filter((item) => allowed.includes(item.value));
}
export function selectedLanguage(health, requested) {
  const options = languageOptions(health);
  const chosen = requested || health?.language || "en-IN";
  if (!options.some((item) => item.value === chosen))
    throw new Error("This speech backend does not support the selected language.");
  return chosen;
}
export function voiceSocketUrl(origin, language, company, agent) {
  if (!VOICE_LANGUAGES.some((item) => item.value === language))
    throw new Error("Unsupported voice language.");
  const url = new URL("/ws", origin);
  url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
  url.searchParams.set("language", language);
  url.searchParams.set("company", company);
  if (agent && agent !== "warehouse") url.searchParams.set("agent_asset", agent);
  return url.toString();
}
