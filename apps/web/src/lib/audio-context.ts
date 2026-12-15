"use client";

// Adapted verbatim from beui.dev/components/motion/range-slider/stepped (lib/audio-context.ts)
// One AudioContext for every synthesized sound on the page.

type AudioContextCtor = typeof AudioContext;

let context: AudioContext | null = null;
let master: GainNode | null = null;
let users = 0;

/** Settings one mounted `SoundProvider` asks for. */
export interface SoundSettingsEntry {
  /** Nesting depth: the deepest provider decides. */
  depth: number;
  enabled: boolean;
  volume: number;
}

const providers = new Set<SoundSettingsEntry>();
let allowed = true;
let volume = 1;

function applySettings() {
  let chosen: SoundSettingsEntry | undefined;
  for (const entry of providers) {
    if (!chosen || entry.depth >= chosen.depth) chosen = entry;
  }
  allowed = chosen?.enabled ?? true;
  volume = Math.min(1, Math.max(0, chosen?.volume ?? 1));
  if (master) master.gain.value = volume;
}

export function registerSoundSettings(entry: SoundSettingsEntry) {
  providers.add(entry);
  applySettings();
  return {
    update: applySettings,
    release() {
      providers.delete(entry);
      applySettings();
    },
  };
}

let unlockInstalled = false;

function unlockMobileAudioContext() {
  if (typeof window === "undefined") return;
  const Ctor =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: AudioContextCtor }).webkitAudioContext;
  if (!Ctor) return;
  if (!context || context.state === "closed") {
    context = new Ctor();
    master = null;
  }
  if (context.state === "suspended") {
    void context.resume().catch(() => undefined);
  }
  // Play a 1-sample silent buffer inside the user gesture to unlock iOS Safari Web Audio
  try {
    const silent = context.createBuffer(1, 1, 22050);
    const src = context.createBufferSource();
    src.buffer = silent;
    src.connect(context.destination);
    src.start(0);
  } catch {
    // Ignore if already unlocked or restricted
  }
}

function ensureMobileUnlockListeners() {
  if (unlockInstalled || typeof window === "undefined") return;
  unlockInstalled = true;
  const onFirstGesture = () => {
    unlockMobileAudioContext();
    if (context && context.state === "running") {
      window.removeEventListener("touchstart", onFirstGesture, true);
      window.removeEventListener("pointerdown", onFirstGesture, true);
      window.removeEventListener("click", onFirstGesture, true);
      window.removeEventListener("keydown", onFirstGesture, true);
    }
  };
  window.addEventListener("touchstart", onFirstGesture, { capture: true, passive: true });
  window.addEventListener("pointerdown", onFirstGesture, { capture: true, passive: true });
  window.addEventListener("click", onFirstGesture, { capture: true, passive: true });
  window.addEventListener("keydown", onFirstGesture, { capture: true, passive: true });
}

export function retainAudioContext() {
  ensureMobileUnlockListeners();
  users++;
  let released = false;
  return () => {
    if (released) return;
    released = true;
    users = Math.max(0, users - 1);
    // Keep the unlocked AudioContext alive across route changes so iOS Safari stays unlocked
  };
}

export function getAudioContext(): AudioContext | null {
  if (!allowed || volume <= 0) return null;
  if (typeof window === "undefined") return null;
  ensureMobileUnlockListeners();
  if (!context || context.state === "closed") {
    const Ctor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: AudioContextCtor }).webkitAudioContext;
    if (!Ctor) return null;
    context = new Ctor();
    master = null;
  }
  if (context.state === "suspended") {
    void context.resume().catch(() => undefined);
  }
  return context;
}

export function audioOutput(ctx: AudioContext): AudioNode {
  if (master?.context !== ctx) {
    master = ctx.createGain();
    master.gain.value = volume;
    master.connect(ctx.destination);
  }
  return master;
}

const gains = new WeakMap<BaseAudioContext, Map<string, GainNode>>();

export function playerGain(ctx: AudioContext, key: string, level: number): GainNode {
  let byKey = gains.get(ctx);
  if (!byKey) {
    byKey = new Map();
    gains.set(ctx, byKey);
  }
  let gain = byKey.get(key);
  if (!gain) {
    gain = ctx.createGain();
    gain.gain.value = level;
    gain.connect(audioOutput(ctx));
    byKey.set(key, gain);
  }
  return gain;
}
