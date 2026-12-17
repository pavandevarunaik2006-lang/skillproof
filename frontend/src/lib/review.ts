/**
 * M3 API: the EvidenceCard, requests for review, faculty review, blind double-marking and
 * deleting all of a student's data (FR-EC-1..4, FR-FR-1..4, FR-AC-3). Shapes mirror the
 * backend records in docs/API.md.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "./api";
import type { ClaimLevel } from "./intake";

export type VerdictStateName = "SUPPORTED" | "WEAK" | "INSUFFICIENT";
export type ClaimStatus = "PENDING" | "ASSESSED" | "UNDER_REVIEW";
export type ReasonCode =
  | "R1_NO_STUDENT_CODE"
  | "R1_FEW_OBSERVATIONS"
  | "R2_INTERVAL_ABOVE_THRESHOLD"
  | "R3_INTERVAL_BELOW_THRESHOLD"
  | "F1_WIDE_INTERVAL"
  | "F2_SIGNALS_DISAGREE"
  | "F3_GRADE_NEEDS_FACULTY";
export type ObservationKind = "CODE" | "VIVA_ANSWER" | "MODIFY_TASK";

export interface VerdictView {
  id: number;
  systemState: VerdictStateName;
  state: VerdictStateName;
  pointEstimate: number;
  ciLow: number;
  ciHigh: number;
  threshold: number;
  ladderLevel: number;
  needsReview: boolean;
  reasons: ReasonCode[];
  rulesVersion: string;
  inputsHash: string;
  computedAt: string;
}

export interface ObservationView {
  kind: ObservationKind;
  score: number;
  /** Absent or null when there is no source, such as code evidence that was not found. */
  sourceId?: number | null;
}

export interface AnswerLine {
  answerId: number;
  position: number;
  question: string;
  filePath: string;
  lineStart: number;
  lineEnd: number;
  score: number | null;
  scoredBy: "LLM" | "FACULTY" | "AWAITING_FACULTY";
  late: boolean;
}

export interface ModifyLine {
  taskId: number;
  status: string;
  runStatus: string | null;
  summary: string | null;
}

export interface ReviewView {
  action: "CONFIRM" | "OVERRIDE";
  newState: VerdictStateName;
  note: string;
  at: string;
}

export interface AppealView {
  id: number;
  status: "OPEN" | "RESOLVED";
  reason: string;
  createdAt: string;
  resolvedAt: string | null;
}

export interface CardView {
  claimId: number;
  skillName: string;
  claimedLevel: ClaimLevel;
  status: ClaimStatus;
  verdict: VerdictView | null;
  observations: ObservationView[];
  sessionId: number | null;
  answers: AnswerLine[];
  modify: ModifyLine | null;
  review: ReviewView | null;
  appeal: AppealView | null;
  canAppeal: boolean;
}

export interface QueueItem {
  verdictId: number;
  claimId: number;
  studentRef: string;
  skillName: string;
  claimedLevel: ClaimLevel;
  state: VerdictStateName;
  ciLow: number;
  ciHigh: number;
  why: ("FLAGGED" | "APPEAL")[];
  appealReason: string | null;
  waitingSince: string;
}

export interface AnswerDetail {
  answerId: number;
  position: number;
  question: string;
  filePath: string;
  lineStart: number;
  lineEnd: number;
  snippet: string | null;
  snippetStart: number;
  answer: string;
  late: boolean;
  gradeStatus: "PENDING" | "GRADED" | "FLAGGED";
  llmScore: number | null;
  llmQuote: string | null;
  llmRationale: string | null;
  gradeNote: string | null;
  facultyScore: number | null;
}

export interface ModifyDetail {
  taskId: number;
  status: string;
  filePath: string | null;
  instruction: string | null;
  patch: string | null;
  runStatus: string | null;
  summary: string | null;
  output: string | null;
  logRef: string | null;
  unavailableReason: string | null;
}

export interface HistoryLine {
  reviewId: number;
  action: "CONFIRM" | "OVERRIDE";
  newState: VerdictStateName;
  note: string;
  at: string;
}

export interface ReviewDetail {
  studentRef: string;
  latest: boolean;
  card: CardView;
  verdict: VerdictView;
  timeExtensionS: number | null;
  answers: AnswerDetail[];
  modify: ModifyDetail | null;
  history: HistoryLine[];
  openAppeal: AppealView | null;
}

export interface MarkItem {
  answerId: number;
  skillName: string;
  question: string;
  filePath: string;
  lineStart: number;
  lineEnd: number;
  snippet: string | null;
  snippetStart: number;
  answer: string;
}

export interface MarkingStats {
  markedByYou: number;
  answersMarkedOnce: number;
  answersMarkedTwice: number;
  marksPerAnswer: number;
}

export interface DeletionResult {
  repositories: number;
  claims: number;
  vivas: number;
  filesNotRemoved: number;
}

/** Plain, neutral wording for each rule (principle 2: evidence, never intent). */
export const REASON_TEXT: Record<ReasonCode, string> = {
  R1_NO_STUDENT_CODE: "No code you wrote that uses this skill (level 2 or above) was found yet.",
  R1_FEW_OBSERVATIONS: "There are fewer than 3 pieces of evidence so far. An assessed viva adds more.",
  R2_INTERVAL_ABOVE_THRESHOLD: "The low end of the 90% interval is at or above the threshold for the level you claimed.",
  R3_INTERVAL_BELOW_THRESHOLD: "The low end of the 90% interval is below the threshold for the level you claimed.",
  F1_WIDE_INTERVAL: "The interval is wide because there is little evidence, so a faculty member will look at it.",
  F2_SIGNALS_DISAGREE: "The viva answers and the modify task point in different directions, so a faculty member will look at it.",
  F3_GRADE_NEEDS_FACULTY: "An answer could not be graded automatically, so a faculty member will mark it.",
};

/** The PRD evidence ladder (0-5). */
export const LADDER: Record<number, string> = {
  0: "Claim only",
  1: "Mentioned",
  2: "Used in your code",
  3: "Used non-trivially",
  4: "Explained",
  5: "Modified under test",
};

export const OBSERVATION_TEXT: Record<ObservationKind, string> = {
  CODE: "Best code evidence",
  VIVA_ANSWER: "Viva answer",
  MODIFY_TASK: "Modify task (counts twice)",
};

/** FR-EC-2: limits shown on every card. */
export const CARD_LIMITS = [
  "Only the repositories and documents you chose were read; other work is not seen.",
  "Certificates and reports count as “mentioned” at most.",
  "Viva grades follow a fixed rubric and can be changed by faculty, who can also change the verdict.",
  "A wide interval means little evidence, not low ability. “Insufficient evidence” never means the claim is false.",
];

const json = (body: unknown, method = "POST"): RequestInit => ({ method, body: JSON.stringify(body) });

export function useCard(claimId: number) {
  return useQuery({ queryKey: ["card", claimId], queryFn: () => api<CardView>(`/claims/${claimId}/card`) });
}

export function useAppeal(claimId: number) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ verdictId, reason }: { verdictId: number; reason: string }) =>
      api<AppealView>(`/verdicts/${verdictId}/appeal`, json({ reason })),
    onSuccess: () => client.invalidateQueries({ queryKey: ["card", claimId] }),
  });
}

export function useReviewQueue() {
  return useQuery({ queryKey: ["review-queue"], queryFn: () => api<QueueItem[]>("/review/queue") });
}

export function useReviewDetail(verdictId: number) {
  return useQuery({
    queryKey: ["review", verdictId],
    queryFn: () => api<ReviewDetail>(`/review/verdicts/${verdictId}`),
  });
}

export function useReviewMutations(verdictId?: number) {
  const client = useQueryClient();
  const refresh = () => {
    void client.invalidateQueries({ queryKey: ["review", verdictId] });
    void client.invalidateQueries({ queryKey: ["review-queue"] });
  };
  return {
    decide: useMutation({
      mutationFn: (body: { action: "CONFIRM" | "OVERRIDE"; newState?: VerdictStateName; note: string }) =>
        api<HistoryLine>(`/review/verdicts/${verdictId}/decision`, json(body)),
      onSuccess: refresh,
    }),
    score: useMutation({
      mutationFn: ({ answerId, score }: { answerId: number; score: number }) =>
        api<ReviewDetail>(`/review/answers/${answerId}/score`, json({ score })),
      onSuccess: refresh,
    }),
    extend: useMutation({
      mutationFn: ({ sessionId, seconds }: { sessionId: number; seconds: number }) =>
        api<{ timeExtensionS: number }>(`/review/vivas/${sessionId}/extend-time`, json({ seconds })),
    }),
  };
}

export function useMarking() {
  const client = useQueryClient();
  const next = useQuery({
    queryKey: ["marking-next"],
    queryFn: async () => (await api<MarkItem | undefined>("/marking/next")) ?? null,
    refetchOnWindowFocus: false,
  });
  const stats = useQuery({ queryKey: ["marking-stats"], queryFn: () => api<MarkingStats>("/marking/stats") });
  const mark = useMutation({
    mutationFn: ({ answerId, score, note }: { answerId: number; score: number; note: string }) =>
      api<MarkingStats>(`/marking/answers/${answerId}`, json({ score, note })),
    onSuccess: (s) => {
      client.setQueryData(["marking-stats"], s);
      void client.invalidateQueries({ queryKey: ["marking-next"] });
    },
  });
  return { next, stats, mark };
}

export function useDeleteData() {
  return useMutation({
    mutationFn: (confirm: string) => api<DeletionResult>("/me/data", json({ confirm }, "DELETE")),
  });
}
