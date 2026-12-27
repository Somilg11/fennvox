export type FloorTheme = "light" | "dark";
export const THEME_COOKIE = "fennvox-theme";
export const themeFrom = (value: string | undefined): FloorTheme => (value === "light" ? "light" : "dark");
