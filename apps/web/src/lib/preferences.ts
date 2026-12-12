"use client";

export type SavedExecutionMode = "ask" | "auto";
export type SavedSlippageCap = "25" | "50" | "75";

export interface UserPreferences {
  executionMode: SavedExecutionMode;
  defaultSlippageBps: SavedSlippageCap;
  soundEnabled: boolean;
}

const STORAGE_KEY = "temper_user_preferences_v1";
const CHANGE_EVENT = "temper:preferences-changed";

export const DEFAULT_USER_PREFERENCES: UserPreferences = {
  executionMode: "ask",
  defaultSlippageBps: "50",
  soundEnabled: true,
};

export function loadUserPreferences(): UserPreferences {
  if (typeof window === "undefined") return DEFAULT_USER_PREFERENCES;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_USER_PREFERENCES;
    const parsed = JSON.parse(raw) as Partial<UserPreferences>;
    return {
      executionMode: parsed.executionMode === "auto" ? "auto" : "ask",
      defaultSlippageBps:
        parsed.defaultSlippageBps === "25" ||
        parsed.defaultSlippageBps === "50" ||
        parsed.defaultSlippageBps === "75"
          ? parsed.defaultSlippageBps
          : "50",
      soundEnabled:
        typeof parsed.soundEnabled === "boolean" ? parsed.soundEnabled : true,
    };
  } catch {
    return DEFAULT_USER_PREFERENCES;
  }
}

export function saveUserPreferences(
  patch: Partial<UserPreferences>
): UserPreferences {
  const next: UserPreferences = {
    ...loadUserPreferences(),
    ...patch,
  };
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      window.dispatchEvent(new CustomEvent(CHANGE_EVENT, { detail: next }));
    } catch {
      // Ignore private-mode storage quota errors
    }
  }
  return next;
}

export function isUiSoundEnabled(): boolean {
  return loadUserPreferences().soundEnabled;
}

export function subscribeUserPreferences(
  listener: (prefs: UserPreferences) => void
): () => void {
  if (typeof window === "undefined") return () => {};
  const onCustom = () => listener(loadUserPreferences());
  const onStorage = (e: StorageEvent) => {
    if (e.key === STORAGE_KEY) listener(loadUserPreferences());
  };
  window.addEventListener(CHANGE_EVENT, onCustom);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(CHANGE_EVENT, onCustom);
    window.removeEventListener("storage", onStorage);
  };
}
