/**
 * M1 API: GitHub connection, repositories, uploads, claims, jobs and evidence (FR-EV-*, FR-CC-*).
 * Shapes mirror the backend records in docs/API.md.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, apiUpload } from "./api";

export interface GitHubStatus {
  configured: boolean;
  connected: boolean;
  login: string | null;
}

export interface StartLinks {
  installUrl: string;
  authorizeUrl: string;
}

export type RepoStatus = "SELECTED" | "INGESTING" | "READY" | "FAILED";

export interface SelectedRepo {
  id: number;
  /** APP: read through the GitHub App; PUBLIC: a public repository added by name. */
  access?: "APP" | "PUBLIC";
  fullName: string;
  defaultBranch: string;
  status: RepoStatus;
  headSha: string | null;
  sizeKb: number | null;
  ingestedAt: string | null;
  lastError: string | null;
  filesAnalysed: number;
  webUrl: string;
}

export interface AvailableRepo {
  fullName: string;
  defaultBranch: string;
  sizeKb: number;
  isPrivate: boolean;
  tooLarge: boolean;
  selected: boolean;
}

export type DocumentKind = "CERTIFICATE" | "REPORT";

export interface DocumentView {
  id: number;
  kind: DocumentKind;
  filename: string;
  pages: number;
  sizeBytes: number;
  textPreview: string;
  uploadedAt: string;
}

export type ClaimLevel = "BEGINNER" | "INTERMEDIATE" | "ADVANCED";

export interface SkillCandidate {
  code: string;
  name: string;
  category: string;
  score: number;
}

export interface Normalisation {
  text: string;
  candidates: SkillCandidate[];
  confident: boolean;
}

export interface ClaimView {
  id: number;
  skillCode: string;
  skillName: string;
  level: ClaimLevel;
  rawText: string;
  status: "PENDING" | "ASSESSED" | "UNDER_REVIEW";
  evidenceCount: number;
  maxLevel: number | null;
  analyzedAt: string | null;
  createdAt: string;
}

export type EvidenceType = "CODE" | "MANIFEST" | "CERTIFICATE" | "REPORT";

export interface EvidenceView {
  id: number;
  type: EvidenceType;
  source: string;
  filePath: string;
  lineStart: number | null;
  lineEnd: number | null;
  ruleId: string;
  level: number;
  authoredShare: number | null;
  belowAuthorshipThreshold: boolean;
  url: string | null;
}

export interface EvidenceList {
  claim: ClaimView;
  explanation: string | null;
  explanationFallback: boolean;
  items: EvidenceView[];
}

export type JobStatus = "QUEUED" | "RUNNING" | "DONE" | "FAILED";

export interface JobView {
  id: number;
  type: "INGEST" | "CLAIMCHECK";
  status: JobStatus;
  result: Record<string, unknown> | null;
  error: string | null;
}

/** Evidence ladder levels 1-3 from ClaimCheck (PRD "AI pipeline and scoring rules"). */
export const EVIDENCE_LEVELS: Record<number, string> = {
  1: "Mentioned",
  2: "Used in code",
  3: "Used non-trivially",
};

export const CLAIM_LEVELS: { value: ClaimLevel; label: string }[] = [
  { value: "BEGINNER", label: "Beginner" },
  { value: "INTERMEDIATE", label: "Intermediate" },
  { value: "ADVANCED", label: "Advanced" },
];

const json = (body: unknown): RequestInit => ({ method: "POST", body: JSON.stringify(body) });

export function useGitHubStatus() {
  return useQuery({ queryKey: ["github"], queryFn: () => api<GitHubStatus>("/github/status") });
}

export function useSelectedRepos() {
  return useQuery({
    queryKey: ["repos"],
    queryFn: () => api<SelectedRepo[]>("/repos"),
    // Poll while an ingest is running so the status updates by itself.
    refetchInterval: (query) => (query.state.data?.some((r) => r.status === "INGESTING") ? 2000 : false),
  });
}

export function useAvailableRepos(enabled: boolean) {
  return useQuery({ queryKey: ["repos", "available"], queryFn: () => api<AvailableRepo[]>("/repos/available"), enabled });
}

export function useDocuments() {
  return useQuery({ queryKey: ["uploads"], queryFn: () => api<DocumentView[]>("/uploads") });
}

export function useClaims() {
  return useQuery({ queryKey: ["claims"], queryFn: () => api<ClaimView[]>("/claims") });
}

export function useEvidence(claimId: number) {
  return useQuery({ queryKey: ["evidence", claimId], queryFn: () => api<EvidenceList>(`/claims/${claimId}/evidence`) });
}

export function useJob(jobId: number | null) {
  return useQuery({
    queryKey: ["job", jobId],
    queryFn: () => api<JobView>(`/jobs/${jobId}`),
    enabled: jobId !== null,
    refetchInterval: (query) => {
      const status = query.state.data?.status;
      return status === "DONE" || status === "FAILED" ? false : 1500;
    },
  });
}

export function useIntakeMutations() {
  const client = useQueryClient();
  const refresh = (...keys: string[]) => Promise.all(keys.map((key) => client.invalidateQueries({ queryKey: [key] })));

  return {
    startGitHub: useMutation({ mutationFn: () => api<StartLinks>("/github/oauth/start") }),
    completeGitHub: useMutation({
      mutationFn: (input: { code: string; state: string }) => api<GitHubStatus>("/github/oauth/callback", json(input)),
      onSuccess: () => refresh("github", "repos"),
    }),
    disconnectGitHub: useMutation({
      mutationFn: () => api<void>("/github/connection", { method: "DELETE" }),
      onSuccess: () => refresh("github", "repos"),
    }),
    selectRepo: useMutation({
      mutationFn: (fullName: string) => api<{ repo: SelectedRepo; jobId: number }>("/repos", json({ fullName })),
      onSuccess: () => refresh("repos"),
    }),
    /** D58: a public repository, read without the GitHub App. */
    addPublicRepo: useMutation({
      mutationFn: (input: { fullName: string; login: string }) =>
        api<{ repo: SelectedRepo; jobId: number }>("/repos/public", json(input)),
      onSuccess: () => refresh("repos"),
    }),
    removeRepo: useMutation({
      mutationFn: (id: number) => api<void>(`/repos/${id}`, { method: "DELETE" }),
      onSuccess: () => refresh("repos"),
    }),
    upload: useMutation({
      mutationFn: ({ file, kind, onProgress }: { file: File; kind: DocumentKind; onProgress?: (fraction: number) => void }) => {
        const form = new FormData();
        form.append("file", file);
        form.append("kind", kind);
        return apiUpload<DocumentView>("/uploads", form, onProgress);
      },
      onSuccess: () => refresh("uploads"),
    }),
    removeDocument: useMutation({
      mutationFn: (id: number) => api<void>(`/uploads/${id}`, { method: "DELETE" }),
      onSuccess: () => refresh("uploads"),
    }),
    normalise: useMutation({ mutationFn: (text: string) => api<Normalisation>("/claims/normalize", json({ text })) }),
    createClaim: useMutation({
      mutationFn: (input: { skillCode: string; level: ClaimLevel; rawText: string }) =>
        api<ClaimView>("/claims", json(input)),
      onSuccess: () => refresh("claims"),
    }),
    analyse: useMutation({
      mutationFn: (claimId: number) => api<{ claimId: number; jobId: number }>(`/claims/${claimId}/analyze`, { method: "POST" }),
    }),
  };
}

/**
 * Reads "owner/name" from what a student pastes: a GitHub URL, an SSH address or the bare name.
 * Returns null when it does not look like a repository.
 */
export function parseRepoName(input: string): string | null {
  const text = input.trim().replace(/\.git$/, "").replace(/\/+$/, "");
  const match =
    text.match(/^(?:https?:\/\/)?(?:www\.)?github\.com\/([^/\s]+)\/([^/\s#?]+)/i) ??
    text.match(/^git@github\.com:([^/\s]+)\/([^/\s]+)$/i) ??
    text.match(/^([^/\s]+)\/([^/\s]+)$/);
  if (!match) return null;
  const [owner, name] = [match[1], match[2]];
  if (!/^[A-Za-z0-9][A-Za-z0-9-]{0,38}$/.test(owner) || !/^[\w.-]{1,100}$/.test(name) || /^\.{1,2}$/.test(name)) return null;
  return `${owner}/${name}`;
}
