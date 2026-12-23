// User appearance and browsing preferences. Only lightweight UI choices live
// here; everything that affects files stays in the Go backend.

export type ThemePreference = "dark" | "light" | "system";
export type GlassIntensity = "soft" | "balanced" | "vivid";
export type ViewMode = "list" | "grid";
export type SortKey = "name" | "size" | "modified" | "upload" | "type";
export type SortDirection = "asc" | "desc";

export interface Preferences {
  theme: ThemePreference;
  glassIntensity: GlassIntensity;
  viewMode: ViewMode;
  sortKey: SortKey;
  sortDirection: SortDirection;
  foldersFirst: boolean;
  notifyComplete: boolean;
  notifyErrors: boolean;
}

export const DEFAULT_PREFERENCES: Preferences = {
  theme: "dark",
  glassIntensity: "balanced",
  viewMode: "list",
  sortKey: "name",
  sortDirection: "asc",
  foldersFirst: true,
  notifyComplete: true,
  notifyErrors: true,
};

const KEY = "xepdrive.preferences.v1";

function pick<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return typeof value === "string" && (allowed as readonly string[]).includes(value)
    ? (value as T)
    : fallback;
}

export function loadPreferences(): Preferences {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return { ...DEFAULT_PREFERENCES };
    const parsed = JSON.parse(raw) as Partial<Preferences> | null;
    if (!parsed || typeof parsed !== "object") return { ...DEFAULT_PREFERENCES };
    return {
      theme: pick(parsed.theme, ["dark", "light", "system"], DEFAULT_PREFERENCES.theme),
      glassIntensity: pick(
        parsed.glassIntensity,
        ["soft", "balanced", "vivid"],
        DEFAULT_PREFERENCES.glassIntensity,
      ),
      viewMode: pick(parsed.viewMode, ["list", "grid"], DEFAULT_PREFERENCES.viewMode),
      sortKey: pick(
        parsed.sortKey,
        ["name", "size", "modified", "upload", "type"],
        DEFAULT_PREFERENCES.sortKey,
      ),
      sortDirection: pick(
        parsed.sortDirection,
        ["asc", "desc"],
        DEFAULT_PREFERENCES.sortDirection,
      ),
      foldersFirst:
        typeof parsed.foldersFirst === "boolean"
          ? parsed.foldersFirst
          : DEFAULT_PREFERENCES.foldersFirst,
      notifyComplete:
        typeof parsed.notifyComplete === "boolean"
          ? parsed.notifyComplete
          : DEFAULT_PREFERENCES.notifyComplete,
      notifyErrors:
        typeof parsed.notifyErrors === "boolean"
          ? parsed.notifyErrors
          : DEFAULT_PREFERENCES.notifyErrors,
    };
  } catch {
    return { ...DEFAULT_PREFERENCES };
  }
}

export function savePreferences(preferences: Preferences): void {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(preferences));
  } catch {
    // Storage may be disabled; the current session still keeps the choice.
  }
}

export function resolveTheme(theme: ThemePreference): "dark" | "light" {
  if (theme === "system") {
    try {
      return window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
    } catch {
      return "dark";
    }
  }
  return theme;
}

/** Apply the chosen palette before or after React renders. */
export function applyPreferencesToDocument(preferences: Preferences): void {
  const root = document.documentElement;
  const resolved = resolveTheme(preferences.theme);
  root.dataset.theme = resolved;
  root.dataset.glass = preferences.glassIntensity;
  root.classList.toggle("dark", resolved === "dark");
  root.style.colorScheme = resolved;
}

/** Keep "System" live when the OS palette changes while the app is open. */
export function watchSystemTheme(onChange: () => void): () => void {
  let media: MediaQueryList | null = null;
  try {
    media = window.matchMedia("(prefers-color-scheme: light)");
  } catch {
    return () => {};
  }
  const handler = () => onChange();
  media.addEventListener("change", handler);
  return () => media.removeEventListener("change", handler);
}
