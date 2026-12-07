/**
 * Pure layout for the hero "skill constellation": node positions and edges.
 * Shared by the WebGL scene and the static SVG poster so both show the same shape.
 * Seeded, so the layout is identical on every load (and in tests).
 */

export type Vec3 = [number, number, number];

export interface Constellation {
  nodes: Vec3[];
  /** Pairs of node indices */
  edges: Array<[number, number]>;
  /** Per node: 0 = claim only, 1 = verified (drawn brighter) */
  verified: boolean[];
}

/** Mulberry32: small, fast, deterministic PRNG. */
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Points spread evenly on a sphere (Fibonacci lattice), with a little seeded jitter. */
export function buildConstellation(count = 48, radius = 3, neighbours = 2, seed = 2026): Constellation {
  const rand = seededRandom(seed);
  const golden = Math.PI * (3 - Math.sqrt(5));
  const nodes: Vec3[] = [];

  for (let i = 0; i < count; i++) {
    const y = 1 - (i / (count - 1)) * 2;
    const ring = Math.sqrt(1 - y * y);
    const theta = golden * i;
    const r = radius * (0.78 + rand() * 0.32);
    // Flatten slightly so the shape reads as a wide constellation behind the headline.
    nodes.push([Math.cos(theta) * ring * r * 1.35, y * r * 0.8, Math.sin(theta) * ring * r]);
  }

  const edgeSet = new Set<string>();
  const edges: Array<[number, number]> = [];
  nodes.forEach((a, i) => {
    const nearest = nodes
      .map((b, j) => ({ j, d: distance(a, b) }))
      .filter(({ j }) => j !== i)
      .sort((p, q) => p.d - q.d)
      .slice(0, neighbours);
    for (const { j } of nearest) {
      const key = i < j ? `${i}-${j}` : `${j}-${i}`;
      if (!edgeSet.has(key)) {
        edgeSet.add(key);
        edges.push(i < j ? [i, j] : [j, i]);
      }
    }
  });

  const verified = nodes.map(() => rand() < 0.6);
  return { nodes, edges, verified };
}

export function distance(a: Vec3, b: Vec3): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

/** Simple perspective projection used by the poster (camera on +z looking at the origin). */
export function project([x, y, z]: Vec3, cameraZ = 9, focal = 4.2): { x: number; y: number; depth: number } {
  const scale = focal / (cameraZ - z);
  return { x: x * scale, y: -y * scale, depth: scale };
}
