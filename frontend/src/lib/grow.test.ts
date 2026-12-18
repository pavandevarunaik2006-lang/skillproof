import { describe, expect, it } from "vitest";
import { compareResume, suggestionsFor, suggestionsForClaim, type ResumeSkill } from "./grow";
import type { ClaimView } from "./intake";
import type { GraphNode, NodeState } from "./m4";

const claim = (over: Partial<ClaimView>): ClaimView => ({
  id: 1, skillCode: "react", skillName: "React", level: "INTERMEDIATE", rawText: "React", status: "ASSESSED",
  evidenceCount: 5, maxLevel: 3, analyzedAt: "2026-12-18T00:00:00Z", createdAt: "2026-12-18T00:00:00Z", ...over,
});
const node = (id: number, code: string, name: string, claimId: number | null): GraphNode =>
  ({ id, code, name, category: "Web", state: null, claimId, claimedLevel: null });
// HTML and CSS -> React -> React Hooks
const graph = {
  nodes: [node(1, "html-css", "HTML and CSS", null), node(2, "react", "React", 1), node(3, "react-hooks", "React Hooks", null)],
  edges: [
    { from: 1, to: 2, type: "PREREQUISITE" as const },
    { from: 2, to: 3, type: "PREREQUISITE" as const },
  ],
};
const kinds = (c: ClaimView, state: NodeState, badged = false) =>
  suggestionsForClaim(c, state, graph, new Set(badged ? [c.id] : [])).map((s) => s.kind);

describe("suggestionsForClaim", () => {
  it.each([
    ["not checked yet", claim({ analyzedAt: null }), "NOT_ASSESSED", false, ["check"]],
    ["no evidence found", claim({ evidenceCount: 0, maxLevel: 0 }), "INSUFFICIENT", false, ["evidence"]],
    ["only mentioned or used lightly", claim({ maxLevel: 2 }), "INSUFFICIENT", false, ["depth"]],
    ["deep code, no viva yet", claim({}), "NOT_ASSESSED", false, ["viva"]],
    ["weak evidence", claim({}), "WEAK", false, ["strengthen"]],
    ["insufficient after a viva", claim({}), "INSUFFICIENT", false, ["strengthen"]],
    ["supported, no badge", claim({}), "SUPPORTED", false, ["share", "next"]],
    ["supported with a badge", claim({}), "SUPPORTED", true, ["next"]],
    ["under faculty review", claim({ status: "UNDER_REVIEW" }), "WEAK", false, []],
  ] as const)("%s", (_why, c, state, badged, expected) => {
    expect(kinds(c, state, badged)).toEqual(expected);
  });

  it("names unclaimed prerequisites when there is no evidence", () => {
    const [s] = suggestionsForClaim(claim({ evidenceCount: 0, maxLevel: 0 }), "INSUFFICIENT", graph, new Set());
    expect(s.detail).toContain("It builds on HTML and CSS");
  });

  it("suggests the skills that build on a supported one", () => {
    const next = suggestionsForClaim(claim({}), "SUPPORTED", graph, new Set([1])).find((s) => s.kind === "next");
    expect(next?.title).toBe("Next after React: React Hooks");
  });

  it("puts unfinished work before new skills", () => {
    const list = suggestionsFor(
      [claim({ id: 1 }), claim({ id: 2, skillCode: "sql", skillName: "SQL", analyzedAt: null })],
      new Map<number, NodeState>([[1, "SUPPORTED"]]),
      graph,
      [],
    );
    expect(list.map((s) => s.kind)).toEqual(["check", "share", "next"]);
  });
});

describe("compareResume", () => {
  const skill = (code: string, name: string): ResumeSkill => ({ code, name, category: "x", mentions: 1, inContext: true, excerpt: name });

  it("sorts resume skills by what the evidence shows", () => {
    const claims = [
      claim({ id: 1, skillCode: "react", skillName: "React" }),
      claim({ id: 2, skillCode: "sql", skillName: "SQL" }),
      claim({ id: 3, skillCode: "docker", skillName: "Docker" }),
    ];
    const states = new Map<number, NodeState>([[1, "SUPPORTED"], [2, "INSUFFICIENT"], [3, "SUPPORTED"]]);
    const result = compareResume([skill("react", "React"), skill("sql", "SQL"), skill("java", "Java")], claims, states);

    expect(result.backed.map((b) => b.skill.code)).toEqual(["react"]);
    expect(result.needsEvidence.map((b) => [b.skill.code, b.state])).toEqual([["sql", "INSUFFICIENT"]]);
    expect(result.notClaimed.map((s) => s.code)).toEqual(["java"]);
    expect(result.missing.map((c) => c.skillCode)).toEqual(["docker"]);
  });
});
