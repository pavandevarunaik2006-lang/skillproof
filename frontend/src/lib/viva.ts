/**
 * M2 API: CodeViva sessions, answers, the modify task and results (FR-CV-1..5).
 * Shapes mirror VivaService's records in docs/API.md.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "./api";

export type VivaMode = "ASSESSED" | "PRACTICE";
export type VivaStatus = "PREPARING" | "READY" | "FINISHED" | "FAILED";
export type ModifyStatus = "PREPARING" | "READY" | "UNAVAILABLE" | "RUNNING" | "DONE";
export type GradeStatus = "PENDING" | "GRADED" | "FLAGGED";

export interface VivaSummary {
  id: number;
  mode: VivaMode | "LIVEPROOF";
  status: VivaStatus;
  startedAt: string;
  finishedAt: string | null;
}

export interface CurrentQuestion {
  id: number;
  position: number;
  text: string;
  filePath: string;
  lineStart: number;
  lineEnd: number;
  snippet: string | null;
  snippetStart: number;
  timeLimitS: number;
  deadline: string;
  secondsLeft: number;
}

export interface ModifyView {
  status: ModifyStatus;
  filePath: string | null;
  instruction: string | null;
  original: string | null;
  unavailableReason: string | null;
  submittedAt: string | null;
  passed: boolean | null;
  runStatus: string | null;
  summary: string | null;
  output: string | null;
}

export interface AnswerResult {
  questionId: number;
  position: number;
  question: string;
  filePath: string;
  lineStart: number;
  lineEnd: number;
  answer: string | null;
  late: boolean;
  gradeStatus: GradeStatus | null;
  score: number | null;
  quote: string | null;
  rationale: string | null;
}

export interface VivaView {
  id: number;
  claimId: number;
  skillName: string;
  mode: VivaMode | "LIVEPROOF";
  status: VivaStatus;
  error: string | null;
  questionCount: number;
  answeredCount: number;
  current: CurrentQuestion | null;
  modify: ModifyView | null;
  results: AnswerResult[];
  startedAt: string;
  finishedAt: string | null;
}

/** The PRD viva rubric, shown next to each score. */
export const RUBRIC: Record<number, string> = {
  0: "Wrong or off-topic",
  1: "Vague, with no reference to the code",
  2: "Correct and refers to the code",
  3: "Correct, refers to the code, and explains a trade-off or consequence",
};

const json = (body: unknown): RequestInit => ({ method: "POST", body: JSON.stringify(body) });

/** Poll only while something is happening in the background. */
export function pollInterval(view: VivaView | undefined): number | false {
  if (!view) return false;
  if (view.status === "PREPARING") return 1500;
  if (view.modify && (view.modify.status === "PREPARING" || view.modify.status === "RUNNING")) return 2000;
  if (view.status === "FINISHED" && view.results.some((r) => r.gradeStatus === "PENDING")) return 2000;
  return false;
}

export function useVivaSessions(claimId: number) {
  return useQuery({ queryKey: ["vivas", claimId], queryFn: () => api<VivaSummary[]>(`/claims/${claimId}/viva`) });
}

export function useViva(sessionId: number) {
  return useQuery({
    queryKey: ["viva", sessionId],
    queryFn: () => api<VivaView>(`/viva/${sessionId}`),
    refetchInterval: (query) => pollInterval(query.state.data),
    refetchOnWindowFocus: false,
  });
}

export function useVivaMutations(sessionId?: number) {
  const client = useQueryClient();
  const store = (view: VivaView) => client.setQueryData(["viva", view.id], view);

  return {
    start: useMutation({
      mutationFn: ({ claimId, mode }: { claimId: number; mode: VivaMode }) =>
        api<{ sessionId: number; jobId: number | null }>(`/claims/${claimId}/viva`, json({ mode })),
      onSuccess: (_, { claimId }) => client.invalidateQueries({ queryKey: ["vivas", claimId] }),
    }),
    answer: useMutation({
      mutationFn: ({ questionId, answer }: { questionId: number; answer: string }) =>
        api<VivaView>(`/viva/${sessionId}/answers`, json({ questionId, answer })),
      onSuccess: store,
    }),
    modify: useMutation({
      mutationFn: (content: string) => api<VivaView>(`/viva/${sessionId}/modify`, json({ content })),
      onSuccess: store,
    }),
    finish: useMutation({
      mutationFn: () => api<VivaView>(`/viva/${sessionId}/finish`, { method: "POST" }),
      onSuccess: (view) => {
        store(view);
        void client.invalidateQueries({ queryKey: ["vivas", view.claimId] });
      },
    }),
  };
}
