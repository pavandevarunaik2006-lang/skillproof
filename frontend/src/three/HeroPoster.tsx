import { useMemo } from "react";
import { buildConstellation, project } from "./constellation";

/**
 * Static SVG version of the hero constellation. Shown at first paint, while the 3D scene
 * loads, and permanently when WebGL is unavailable. Same layout as the 3D scene.
 */
export function HeroPoster() {
  const { points, lines } = useMemo(() => {
    const { nodes, edges, verified } = buildConstellation(48, 3, 2);
    const projected = nodes.map((n) => project(n));
    return {
      points: projected.map((p, i) => ({ ...p, verified: verified[i] })),
      lines: edges.map(([a, b]) => [projected[a], projected[b]] as const),
    };
  }, []);

  return (
    <svg viewBox="-3.4 -2.2 6.8 4.4" preserveAspectRatio="xMidYMid slice" className="h-full w-full" aria-hidden="true">
      <defs>
        <radialGradient id="sp-poster-glow" cx="50%" cy="50%" r="60%">
          <stop offset="0%" stopColor="var(--sp-violet)" stopOpacity="0.28" />
          <stop offset="60%" stopColor="var(--sp-cyan)" stopOpacity="0.06" />
          <stop offset="100%" stopColor="var(--sp-bg)" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="sp-poster-edge" x1="0" x2="1">
          <stop offset="0" stopColor="var(--sp-cyan)" />
          <stop offset="1" stopColor="var(--sp-violet)" />
        </linearGradient>
      </defs>
      <rect x="-3.4" y="-2.2" width="6.8" height="4.4" fill="url(#sp-poster-glow)" />
      <ellipse cx="0" cy="0" rx="0.62" ry="0.2" fill="none" stroke="var(--sp-violet)" strokeWidth="0.012" opacity="0.8" />
      <g stroke="url(#sp-poster-edge)" strokeWidth="0.008" opacity="0.4">
        {lines.map(([a, b], i) => (
          <line key={i} x1={a.x} y1={a.y} x2={b.x} y2={b.y} />
        ))}
      </g>
      <g>
        {points.map((p, i) => (
          <circle
            key={i}
            cx={p.x}
            cy={p.y}
            r={(p.verified ? 0.035 : 0.022) * p.depth * 2}
            fill={p.verified ? (i % 2 ? "var(--sp-cyan)" : "var(--sp-violet)") : "var(--sp-text-faint)"}
            opacity={p.verified ? 0.95 : 0.5}
          />
        ))}
      </g>
    </svg>
  );
}
