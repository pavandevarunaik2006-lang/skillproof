/**
 * M4 API: SkillGraph (FR-SG-1), TaskBridge gap reports and practice challenges (FR-TB-1,
 * FR-TB-2), and LiveProof badges and re-checks (FR-LP-1, FR-LP-2). Shapes mirror docs/API.md.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "./api";
import type { ClaimLevel } from "./intake";

// ---------------------------------------------------------------- SkillGraph

export type NodeState = "SUPPORTED" | "WEAK" | "INSUFFICIENT" | "NOT_ASSESSED" | null;

export interface GraphNode {
  id: number;
  code: string;
  name: string;
  category: string;
  state: NodeState;
  claimId: number | null;
  claimedLevel: ClaimLevel | null;
}

export interface GraphEdge {
  from: number;
  to: number;
  type: "PREREQUISITE" | "RELATED";
}

export interface SkillGraph {
  nodes: GraphNode[];
  edges: GraphEdge[];
}

/** Neutral wording for each node state (principle 3: no evidence is never "false"). */
export const NODE_STATE_TEXT: Record<string, string> = {
  SUPPORTED: "Supported",
  WEAK: "Weak evidence",
  INSUFFICIENT: "Insufficient evidence",
  NOT_ASSESSED: "Claimed, not assessed yet",
  NONE: "Not claimed",
};

export function useSkillGraph() {
  return useQuery({ queryKey: ["skill-graph"], queryFn: () => api<SkillGraph>("/skills/graph") });
}

// ---------------------------------------------------------------- TaskBridge

export interface RoleView {
  code: string;
  name: string;
  language: string;
  skillCount: number;
}

export type GapStatus = "MET" | "BELOW_LEVEL" | "WEAK" | "NO_EVIDENCE" | "NOT_ASSESSED" | "NOT_CLAIMED";

export const GAP_TEXT: Record<GapStatus, string> = {
  MET: "Met",
  BELOW_LEVEL: "Claimed below the level this role needs",
  WEAK: "Evidence is weak so far",
  NO_EVIDENCE: "Not enough evidence yet",
  NOT_ASSESSED: "Claimed, not assessed yet",
  NOT_CLAIMED: "Not claimed yet",
};

export interface GapItem {
  skillId: number;
  code: string;
  name: string;
  minLevel: ClaimLevel;
  status: GapStatus;
  claimId: number | null;
  depth: number;
  waitsFor: string[];
}

export interface GapItemView {
  item: GapItem;
  challengeLanguage: string | null;
  readyChallenges: number;
}

export interface GapView {
  roleCode: string;
  roleName: string;
  language: string;
  met: number;
  total: number;
  items: GapItemView[];
}

export interface ChallengeSummary {
  id: number;
  title: string;
  status: "GENERATING" | "READY" | "REJECTED";
}

export interface SkillChallenges {
  skillCode: string;
  skillName: string;
  language: string;
  generating: boolean;
  canRequestMore: boolean;
  challenges: ChallengeSummary[];
}

export interface AttemptView {
  id: number;
  status: "RUNNING" | "DONE";
  runStatus: string | null;
  passed: boolean | null;
  output: string | null;
  createdAt: string;
}

export interface ChallengeView {
  id: number;
  skillCode: string;
  skillName: string;
  language: string;
  title: string;
  statement: string;
  filePath: string;
  starter: string;
  attempts: AttemptView[];
}

export function useRoles() {
  return useQuery({ queryKey: ["roles"], queryFn: () => api<RoleView[]>("/taskbridge/roles") });
}

export function useGap(roleCode: string | null) {
  return useQuery({
    queryKey: ["gap", roleCode],
    queryFn: () => api<GapView>(`/taskbridge/roles/${roleCode}/gap`),
    enabled: roleCode !== null,
  });
}

export function useSkillChallenges(skillCode: string, language: string | null) {
  return useQuery({
    queryKey: ["challenges", skillCode, language],
    queryFn: () => api<SkillChallenges>(`/taskbridge/skills/${skillCode}/challenges?language=${language}`),
    enabled: language !== null,
    refetchInterval: (query) => (query.state.data?.generating ? 3000 : false),
  });
}

export function useChallenge(id: number) {
  return useQuery({
    queryKey: ["challenge", id],
    queryFn: () => api<ChallengeView>(`/taskbridge/challenges/${id}`),
    refetchInterval: (query) => (query.state.data?.attempts.some((a) => a.status === "RUNNING") ? 2000 : false),
  });
}

export function useTaskBridgeMutations() {
  const client = useQueryClient();
  return {
    requestChallenge: useMutation({
      mutationFn: ({ skillCode, language }: { skillCode: string; language: string }) =>
        api<{ challengeId: number; jobId: number | null }>(`/taskbridge/skills/${skillCode}/challenges`, {
          method: "POST",
          body: JSON.stringify({ language }),
        }),
      onSuccess: (_, { skillCode }) => client.invalidateQueries({ queryKey: ["challenges", skillCode] }),
    }),
    submitAttempt: useMutation({
      mutationFn: ({ challengeId, content }: { challengeId: number; content: string }) =>
        api<{ attemptId: number; jobId: number }>(`/taskbridge/challenges/${challengeId}/attempts`, {
          method: "POST",
          body: JSON.stringify({ content }),
        }),
      onSuccess: (_, { challengeId }) => client.invalidateQueries({ queryKey: ["challenge", challengeId] }),
    }),
  };
}

// ---------------------------------------------------------------- LiveProof

export type BadgeStatus = "ACTIVE" | "RE_VERIFIED" | "NOT_RE_VERIFIED" | "DECLINED";
export type RecheckStatus = "PENDING" | "ACCEPTED" | "DECLINED" | "COMPLETED";
export type RecheckResult = "RE_VERIFIED" | "NOT_RE_VERIFIED" | "DECLINED" | "EXPIRED";

export const BADGE_STATUS_TEXT: Record<BadgeStatus, string> = {
  ACTIVE: "Verified",
  RE_VERIFIED: "Re-verified",
  NOT_RE_VERIFIED: "Not re-verified at the last re-check",
  DECLINED: "Last re-check declined",
};

export const RECHECK_TEXT: Record<RecheckResult, string> = {
  RE_VERIFIED: "Re-verified",
  NOT_RE_VERIFIED: "Not re-verified",
  DECLINED: "Declined by the student",
  EXPIRED: "Not answered in time",
};

export interface EvidenceSummary {
  ladderLevel: number;
  estimate: number;
  ciLow: number;
  ciHigh: number;
  codeItems: number;
  maxCodeLevel: number;
  documents: number;
  vivaAnswersCounted: number;
  vivaMeanScore: number | null;
  modifyTaskPassed: boolean | null;
}

export interface RecheckLine {
  requestedAt: string;
  status: RecheckStatus;
  result: RecheckResult | null;
  closedAt: string | null;
}

export interface PublicBadge {
  slug: string;
  skillName: string;
  holderName: string | null;
  claimedLevel: ClaimLevel;
  verdict: string;
  status: BadgeStatus;
  issuedAt: string;
  lastVerifiedAt: string | null;
  stillCurrent: boolean;
  rulesVersion: string;
  evidence: EvidenceSummary;
  rechecks: RecheckLine[];
}

export interface RequestView {
  id: number;
  requesterEmail: string | null;
  status: RecheckStatus;
  result: RecheckResult | null;
  sessionId: number | null;
  requestedAt: string;
  closedAt: string | null;
}

export interface MyBadge {
  id: number;
  slug: string;
  claimId: number;
  skillName: string;
  holderName: string | null;
  status: BadgeStatus;
  issuedAt: string;
  lastVerifiedAt: string | null;
  stillCurrent: boolean;
  requests: RequestView[];
}

export function useMyBadges() {
  return useQuery({ queryKey: ["badges"], queryFn: () => api<MyBadge[]>("/badges") });
}

export function usePublicBadge(slug: string) {
  return useQuery({
    queryKey: ["public-badge", slug],
    queryFn: () => api<PublicBadge>(`/public/badges/${encodeURIComponent(slug)}`),
    retry: false,
  });
}

export function useLiveProofMutations() {
  const client = useQueryClient();
  const refresh = () => client.invalidateQueries({ queryKey: ["badges"] });
  return {
    create: useMutation({
      mutationFn: ({ claimId, holderName }: { claimId: number; holderName: string }) =>
        api<MyBadge>("/badges", { method: "POST", body: JSON.stringify({ claimId, holderName }) }),
      onSuccess: refresh,
    }),
    remove: useMutation({
      mutationFn: (badgeId: number) => api<void>(`/badges/${badgeId}`, { method: "DELETE" }),
      onSuccess: refresh,
    }),
    accept: useMutation({
      mutationFn: (requestId: number) =>
        api<{ requestId: number; sessionId: number; jobId: number | null }>(`/recheck-requests/${requestId}/accept`, {
          method: "POST",
        }),
      onSuccess: refresh,
    }),
    decline: useMutation({
      mutationFn: (requestId: number) => api<RequestView>(`/recheck-requests/${requestId}/decline`, { method: "POST" }),
      onSuccess: refresh,
    }),
  };
}

export function useRequestRecheck(slug: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (email: string) =>
      api<void>(`/public/badges/${encodeURIComponent(slug)}/recheck`, {
        method: "POST",
        body: JSON.stringify({ email }),
      }),
    onSuccess: () => client.invalidateQueries({ queryKey: ["public-badge", slug] }),
  });
}
