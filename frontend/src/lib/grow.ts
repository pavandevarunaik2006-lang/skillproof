/**
 * Skill improvement suggestions and the resume check (D63, D64). Both are plain rules over the
 * student's real claims, EvidenceCard states and the skill graph; no LLM is involved, and neither
 * ever changes a verdict.
 */
import { useMutation } from "@tanstack/react-query";
import { LADDER_STEPS } from "../design";
import { apiUpload } from "./api";
import type { ClaimView } from "./intake";
import type { GraphEdge, GraphNode, MyBadge, NodeState } from "./m4";

// ---------------------------------------------------------------- suggestions

export type SuggestionKind = "check" | "evidence" | "depth" | "viva" | "strengthen" | "share" | "next";

export interface Suggestion {
  key: string;
  kind: SuggestionKind;
  skillName: string;
  title: string;
  detail: string;
  action: { label: string; to: string };
}

/** Lower comes first: finish what is started before reaching for new skills. */
const ORDER: Record<SuggestionKind, number> = { check: 0, viva: 1, evidence: 2, depth: 3, strengthen: 4, share: 5, next: 6 };

const NON_TRIVIAL = 3;

function names(ids: number[], byId: Map<number, GraphNode>): string {
  const list = ids.map((id) => byId.get(id)?.name).filter(Boolean) as string[];
  if (list.length <= 1) return list.join("");
  return `${list.slice(0, -1).join(", ")} and ${list[list.length - 1]}`;
}

/** What one claim needs next, from its real state. */
export function suggestionsForClaim(
  claim: ClaimView,
  state: NodeState | undefined,
  graph: { nodes: GraphNode[]; edges: GraphEdge[] },
  badgeClaimIds: Set<number>,
): Suggestion[] {
  const byId = new Map(graph.nodes.map((n) => [n.id, n]));
  const node = graph.nodes.find((n) => n.code === claim.skillCode);
  const prereqs = node ? graph.edges.filter((e) => e.type === "PREREQUISITE" && e.to === node.id).map((e) => e.from) : [];
  const unclaimedPrereqs = prereqs.filter((id) => byId.get(id)?.claimId == null);
  const claimLink = `/app/claims/${claim.id}`;
  const base = { skillName: claim.skillName };
  const out: Suggestion[] = [];

  if (claim.status === "UNDER_REVIEW") return out; // A person is looking at it; nothing to add.

  if (!claim.analyzedAt) {
    out.push({ ...base, key: `${claim.id}-check`, kind: "check", title: `Run ClaimCheck on ${claim.skillName}`,
      detail: "ClaimCheck reads the repositories and documents you added and finds where you use this skill.",
      action: { label: "Open the claim", to: claimLink } });
    return out;
  }

  const level = claim.maxLevel ?? 0;
  if (claim.evidenceCount === 0 || level === 0) {
    const builds = unclaimedPrereqs.length ? ` It builds on ${names(unclaimedPrereqs, byId)}, which you have not claimed yet.` : "";
    out.push({ ...base, key: `${claim.id}-evidence`, kind: "evidence", title: `Show ${claim.skillName} in your own code`,
      detail: `ClaimCheck found no use of ${claim.skillName} in what you added. Add a repository where you use it, or build a small project with it.${builds}`,
      action: { label: "Add evidence", to: "/app/evidence" } });
    return out;
  }

  if (level < NON_TRIVIAL) {
    out.push({ ...base, key: `${claim.id}-depth`, kind: "depth", title: `Use ${claim.skillName} more deeply`,
      detail: `Your code reaches ladder ${level} (${LADDER_STEPS[level].toLowerCase()}). Ladder ${NON_TRIVIAL} needs a feature built around ${claim.skillName}, not a single import or call. A TaskBridge challenge is a good place to start.`,
      action: { label: "Practise in TaskBridge", to: "/app/taskbridge" } });
    return out;
  }

  if (!state || state === "NOT_ASSESSED") {
    out.push({ ...base, key: `${claim.id}-viva`, kind: "viva", title: `Take the assessed viva for ${claim.skillName}`,
      detail: `Your code already uses ${claim.skillName} non-trivially. The viva asks you to explain and change that code; it is the step that can make the claim Supported.`,
      action: { label: "Open the claim", to: claimLink } });
    return out;
  }

  if (state === "WEAK" || state === "INSUFFICIENT") {
    const what = state === "WEAK" ? "shows weak evidence" : "does not show enough to judge yet";
    out.push({ ...base, key: `${claim.id}-strengthen`, kind: "strengthen", title: `Strengthen ${claim.skillName}`,
      detail: `The EvidenceCard ${what}. Read which step is missing on it, practise explaining your own ${claim.skillName} code, then take an assessed viva.`,
      action: { label: "Read the EvidenceCard", to: claimLink } });
    return out;
  }

  // SUPPORTED: share it, then grow from it.
  if (!badgeClaimIds.has(claim.id)) {
    out.push({ ...base, key: `${claim.id}-share`, kind: "share", title: `Share ${claim.skillName} with a badge`,
      detail: "A LiveProof badge is a public link to this EvidenceCard's summary, without your code or email.",
      action: { label: "Publish a badge", to: "/app/badges" } });
  }
  const next = node
    ? graph.edges.filter((e) => e.type === "PREREQUISITE" && e.from === node.id && byId.get(e.to)?.claimId == null).map((e) => e.to)
    : [];
  if (next.length) {
    out.push({ ...base, key: `${claim.id}-next`, kind: "next", title: `Next after ${claim.skillName}: ${names(next.slice(0, 3), byId)}`,
      detail: `These build directly on ${claim.skillName}, which your evidence already supports.`,
      action: { label: "See it on the skill graph", to: "/app/skills" } });
  }
  return out;
}

export function suggestionsFor(
  claims: ClaimView[],
  stateOf: Map<number, NodeState>,
  graph: { nodes: GraphNode[]; edges: GraphEdge[] },
  badges: MyBadge[],
): Suggestion[] {
  const badgeClaimIds = new Set(badges.map((b) => b.claimId));
  return claims
    .flatMap((c) => suggestionsForClaim(c, stateOf.get(c.id), graph, badgeClaimIds))
    .sort((a, b) => ORDER[a.kind] - ORDER[b.kind] || a.skillName.localeCompare(b.skillName));
}

// ---------------------------------------------------------------- resume check

export interface ResumeSkill {
  code: string;
  name: string;
  category: string;
  mentions: number;
  /** Named on a line that describes work, not only in a skills list. */
  inContext: boolean;
  excerpt: string;
}

export interface ResumeAnalysis {
  pages: number;
  words: number;
  githubLinked: boolean;
  quantifiedLines: number;
  skills: ResumeSkill[];
}

export function useAnalyseResume() {
  return useMutation({
    mutationFn: ({ file, onProgress }: { file: File; onProgress?: (f: number) => void }) => {
      const form = new FormData();
      form.append("file", file);
      return apiUpload<ResumeAnalysis>("/resume/analyze", form, onProgress);
    },
  });
}

export interface ResumeComparison {
  /** On the resume, claimed, and the EvidenceCard shows Supported. */
  backed: { skill: ResumeSkill; claim: ClaimView }[];
  /** On the resume and claimed, but the evidence does not support it yet. */
  needsEvidence: { skill: ResumeSkill; claim: ClaimView; state: NodeState }[];
  /** On the resume but not claimed in SkillProof. */
  notClaimed: ResumeSkill[];
  /** Supported by evidence but missing from the resume. */
  missing: ClaimView[];
}

export function compareResume(skills: ResumeSkill[], claims: ClaimView[], stateOf: Map<number, NodeState>): ResumeComparison {
  const claimByCode = new Map(claims.map((c) => [c.skillCode, c]));
  const onResume = new Set(skills.map((s) => s.code));
  const result: ResumeComparison = { backed: [], needsEvidence: [], notClaimed: [], missing: [] };
  for (const skill of skills) {
    const claim = claimByCode.get(skill.code);
    if (!claim) result.notClaimed.push(skill);
    else if (stateOf.get(claim.id) === "SUPPORTED") result.backed.push({ skill, claim });
    else result.needsEvidence.push({ skill, claim, state: stateOf.get(claim.id) ?? "NOT_ASSESSED" });
  }
  result.missing = claims.filter((c) => stateOf.get(c.id) === "SUPPORTED" && !onResume.has(c.skillCode));
  return result;
}
