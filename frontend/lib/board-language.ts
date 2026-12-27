"use client";
import { useSyncExternalStore } from "react";

/** The languages Sarvam's Mayura model writes, each under its own name. */
export const LANGUAGES = [
  { value: "en-IN", label: "English" },
  { value: "hi-IN", label: "हिन्दी" },
  { value: "bn-IN", label: "বাংলা" },
  { value: "gu-IN", label: "ગુજરાતી" },
  { value: "kn-IN", label: "ಕನ್ನಡ" },
  { value: "ml-IN", label: "മലയാളം" },
  { value: "mr-IN", label: "मराठी" },
  { value: "od-IN", label: "ଓଡ଼ିଆ" },
  { value: "pa-IN", label: "ਪੰਜਾਬੀ" },
  { value: "ta-IN", label: "தமிழ்" },
  { value: "te-IN", label: "తెలుగు" },
];
const KEY = "fennvox-board-language";
const changed = new Set<() => void>();
let chosen: string | null = null;
function read() {
  if (chosen === null) {
    try {
      chosen = localStorage.getItem(KEY) ?? "";
    } catch {
      chosen = "";
    }
    if (!LANGUAGES.some(({ value }) => value === chosen)) chosen = "";
  }
  return chosen;
}
function subscribe(listener: () => void) {
  changed.add(listener);
  return () => {
    changed.delete(listener);
  };
}
function choose(value: string) {
  chosen = value;
  try {
    localStorage.setItem(KEY, value);
  } catch {
    // Private windows may refuse storage. The choice then lasts until the page closes.
  }
  changed.forEach((listener) => listener());
}
/** The reader's choice, remembered in this browser. Empty means the words as reported. */
export const useBoardLanguage = () => [useSyncExternalStore(subscribe, read, () => ""), choose] as const;
