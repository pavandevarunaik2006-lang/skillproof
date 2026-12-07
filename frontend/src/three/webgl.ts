/** True when the browser can create a WebGL2 (or WebGL1) context. Checked once per page load. */
let cached: boolean | undefined;

export function hasWebGL(): boolean {
  if (cached !== undefined) return cached;
  try {
    const canvas = document.createElement("canvas");
    cached = Boolean(canvas.getContext("webgl2") ?? canvas.getContext("webgl"));
  } catch {
    cached = false;
  }
  return cached;
}

export type Quality = "low" | "medium" | "high";

/** Starting quality from cheap hints; PerformanceMonitor adjusts it from measured frame rate. */
export function initialQuality(): Quality {
  const cores = navigator.hardwareConcurrency ?? 4;
  const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 4;
  const smallScreen = window.matchMedia("(max-width: 767px)").matches;
  if (cores <= 4 || memory <= 2) return "low";
  if (smallScreen || cores <= 6) return "medium";
  return "high";
}

export const qualitySettings: Record<Quality, { particles: number; dpr: [number, number]; bloom: boolean; dof: boolean }> = {
  low: { particles: 48, dpr: [1, 1], bloom: false, dof: false },
  medium: { particles: 96, dpr: [1, 1.5], bloom: true, dof: false },
  high: { particles: 160, dpr: [1, 2], bloom: true, dof: true },
};

export function stepQuality(current: Quality, direction: "up" | "down"): Quality {
  const order: Quality[] = ["low", "medium", "high"];
  const index = order.indexOf(current) + (direction === "up" ? 1 : -1);
  return order[Math.min(order.length - 1, Math.max(0, index))];
}
