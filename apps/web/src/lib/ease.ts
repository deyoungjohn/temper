// Adapted from beui.dev (lib/ease.ts)
export const SPRING_GLIDE = {
  type: "spring",
  stiffness: 700,
  damping: 50,
  mass: 0.5,
} as const;

export const SPRING_PRESS = {
  type: "spring",
  stiffness: 500,
  damping: 32,
  mass: 0.7,
} as const;

export const SPRING_LAYOUT = {
  type: "spring",
  stiffness: 420,
  damping: 36,
  mass: 0.8,
} as const;

export const EASE_OUT = [0.22, 1, 0.36, 1] as const;
export const EASE_IN_OUT = [0.42, 0, 0.58, 1] as const;
