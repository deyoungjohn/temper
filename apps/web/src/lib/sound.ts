"use client";

import { useCallback, useEffect } from "react";
import { retainAudioContext } from "@/lib/audio-context";
import type { PlayOptions, Sound } from "@/lib/sounds/engine";
import { tickSound } from "@/lib/sounds/tick";

export interface UseSoundOptions extends PlayOptions {
  enabled?: boolean;
}

/**
 * BeUI-compatible hook for playing a synthesized Sound recipe while
 * automatically retaining/releasing the shared AudioContext.
 */
export function useSound(sound: Sound, options?: UseSoundOptions) {
  const enabled = options?.enabled ?? true;
  const volume = options?.volume;
  const pitch = options?.pitch;

  useEffect(() => {
    if (!enabled) return;
    return retainAudioContext();
  }, [enabled]);

  return useCallback(
    (overrides?: PlayOptions) => {
      if (!enabled) return;
      try {
        sound.play({
          volume: overrides?.volume ?? volume,
          pitch: overrides?.pitch ?? pitch,
        });
      } catch {
        // Ignore autoplay or Web Audio errors
      }
    },
    [enabled, sound, volume, pitch]
  );
}

/**
 * Imperative helper backed directly by BeUI's exact dry metal `tickSound`.
 */
export function playSelectTick(enabled = true): void {
  if (!enabled || typeof window === "undefined") return;
  try {
    tickSound.play();
  } catch {
    // Ignore autoplay or Web Audio errors
  }
}

export const playTabTick = playSelectTick;
