import { describe, expect, it } from "vitest";
import { buildConstellation, distance, seededRandom } from "./constellation";

describe("constellation layout", () => {
  it("is deterministic for a seed, so the poster matches the 3D scene", () => {
    expect(buildConstellation()).toEqual(buildConstellation());
    expect(buildConstellation(48, 3, 2, 1)).not.toEqual(buildConstellation(48, 3, 2, 2));
  });

  it("creates the requested nodes and links each one to its neighbours without duplicates", () => {
    const { nodes, edges, verified } = buildConstellation(40, 3, 2);

    expect(nodes).toHaveLength(40);
    expect(verified).toHaveLength(40);
    const keys = edges.map(([a, b]) => `${a}-${b}`);
    expect(new Set(keys).size).toBe(keys.length);
    expect(edges.every(([a, b]) => a < b)).toBe(true);
    const linked = new Set(edges.flat());
    expect(linked.size).toBe(40);
  });

  it("keeps nodes inside a bounded volume", () => {
    const { nodes } = buildConstellation();
    expect(Math.max(...nodes.map((n) => distance(n, [0, 0, 0])))).toBeLessThan(6);
  });

  it("seeded random stays in [0, 1)", () => {
    const rand = seededRandom(7);
    const values = Array.from({ length: 1000 }, rand);
    expect(Math.min(...values)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...values)).toBeLessThan(1);
  });
});
