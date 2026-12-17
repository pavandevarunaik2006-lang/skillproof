/**
 * Motion tokens for JavaScript animation (Motion). Mirrors the --sp-dur-* and
 * --sp-ease-* variables in tokens.css; tokens.test.ts fails if they drift apart.
 */
export const duration = {
  fast: 0.12,
  base: 0.2,
  slow: 0.6,
} as const;

export const ease = {
  out: [0.2, 0.8, 0.2, 1],
  inOut: [0.65, 0, 0.35, 1],
} as const;

/** The one transition for overlays (menus, drawers, dialogs, toasts). Pages never animate. */
export const calmTransition = { duration: duration.base, ease: ease.out };
