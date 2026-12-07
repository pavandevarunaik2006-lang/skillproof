/**
 * Motion tokens for JavaScript animation (Motion, GSAP). Mirrors the --sp-dur-* and
 * --sp-ease-* variables in tokens.css; motion.test.ts fails if they drift apart.
 */
export const duration = {
  fast: 0.15,
  base: 0.25,
  slow: 0.5,
} as const;

export const ease = {
  out: [0.22, 1, 0.36, 1],
  inOut: [0.65, 0, 0.35, 1],
} as const;

/** GSAP accepts CSS cubic-bezier strings through CustomEase; these are the closest built-ins. */
export const gsapEase = {
  out: "expo.out",
  inOut: "power3.inOut",
} as const;

/** Restrained transition for app screens (viva and review use this, nothing larger). */
export const calmTransition = { duration: duration.base, ease: ease.out };
