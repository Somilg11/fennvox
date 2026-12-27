"use client";
import { createContext, useContext, useSyncExternalStore, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { Moon, Sun } from "lucide-react";
import { THEME_COOKIE, themeFrom, type FloorTheme } from "@/lib/floor-theme";

const changed = new Set<() => void>();
const subscribe = (listener: () => void) => {
  changed.add(listener);
  return () => {
    changed.delete(listener);
  };
};
const read = () => themeFrom(document.cookie.match(new RegExp(`(?:^|; )${THEME_COOKIE}=(\\w+)`))?.[1]);
const Theme = createContext<FloorTheme | null>(null);
export const useFloorTheme = () => useContext(Theme);

/** Page shell for the ticket board and the call page. The choice lives in a cookie, so the server
 * already sends the right colours and the page never flashes. Both pages share the choice. */
export function FloorShell({ initial, children }: { initial: FloorTheme; children: ReactNode }) {
  const theme = useSyncExternalStore(subscribe, read, () => initial);
  return (
    <Theme.Provider value={theme}>
      <div className="floor" data-theme={theme}>{children}</div>
    </Theme.Provider>
  );
}

/** Renders nothing on pages that have only one look. */
export function ThemeToggle({ light = "Light mode", dark = "Dark mode" }: { light?: string; dark?: string }) {
  const theme = useFloorTheme();
  if (!theme) return null;
  const next = theme === "light" ? "dark" : "light";
  const label = next === "light" ? light : dark;
  const apply = () => {
    document.cookie = `${THEME_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`;
    changed.forEach((listener) => listener());
  };
  return (
    <button
      type="button"
      className="floor-link floor-theme"
      aria-label={label}
      title={label}
      onClick={() => {
        const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        if (still || !document.startViewTransition) apply();
        else document.startViewTransition(() => flushSync(apply));
      }}
    >
      {next === "light" ? <Sun size={16} /> : <Moon size={16} />}
    </button>
  );
}
