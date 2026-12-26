export type VoiceLanguage = "en-IN" | "hi-IN" | "hinglish";
export type LanguageHealth = { languages?: string[]; language?: string } | null | undefined;
export const VOICE_LANGUAGES: { value: VoiceLanguage; label: string }[];
export function languageOptions(health: LanguageHealth): { value: VoiceLanguage; label: string }[];
export function selectedLanguage(health: LanguageHealth, requested?: string | null): VoiceLanguage;
export function voiceSocketUrl(origin: string, language: string, backendOverride?: string, agentAssetId?: string): string;
