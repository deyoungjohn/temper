"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Hydration-safe localStorage-backed state hook for client UI toggles, tabs,
 * and controls so state persists across tab switches, route navigation, and reloads.
 */
export function useLocalStorageState<T>(
  key: string,
  defaultValue: T,
  validate?: (value: unknown) => value is T
): [T, (next: T | ((prev: T) => T)) => void] {
  const [state, setState] = useState<T>(defaultValue);
  const validateRef = useRef(validate);
  validateRef.current = validate;

  // Hydrate from localStorage on client mount (avoids SSR/client hydration mismatch)
  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const raw = window.localStorage.getItem(key);
      if (raw === null) return;
      const parsed: unknown = JSON.parse(raw);
      if (!validateRef.current || validateRef.current(parsed)) {
        setState(parsed as T);
      }
    } catch {
      // Ignore malformed storage values or private-mode restrictions
    }
  }, [key]);

  const setPersistedState = useCallback(
    (next: T | ((prev: T) => T)) => {
      setState((prev) => {
        const resolved =
          typeof next === "function" ? (next as (p: T) => T)(prev) : next;
        if (typeof window !== "undefined") {
          try {
            window.localStorage.setItem(key, JSON.stringify(resolved));
          } catch {
            // Ignore quota or storage restrictions
          }
        }
        return resolved;
      });
    },
    [key]
  );

  return [state, setPersistedState];
}
