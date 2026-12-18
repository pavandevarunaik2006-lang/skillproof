import { useQueryClient } from "@tanstack/react-query";
import { Check, CircleAlert, LoaderCircle } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Link } from "react-router";
import { Button, EvidenceLadder, Input, Label, cx } from "../design";
import { api } from "../lib/api";
import { parseRepoName, type ClaimView, type SelectedRepo } from "../lib/intake";
import { FormError } from "../pages/auth/AuthLayout";
import { errorText } from "./AppLayout";

interface JobView {
  id: number;
  status: "QUEUED" | "RUNNING" | "DONE" | "FAILED";
  error?: string | null;
}

type StepState = "waiting" | "running" | "done" | "failed";

interface Step {
  label: string;
  state: StepState;
  detail?: string;
}

/** Polls a job until it ends. Long work runs as a Job on the server (see CLAUDE.md). */
async function waitForJob(jobId: number): Promise<JobView> {
  for (;;) {
    const job = await api<JobView>(`/jobs/${jobId}`);
    if (job.status === "DONE" || job.status === "FAILED") return job;
    await new Promise((resolve) => setTimeout(resolve, 1500));
  }
}

/**
 * Paste a public GitHub repository and analyse it in one go (D58): add it, read it with
 * authorship, then run ClaimCheck for every claim and show what was found. Evidence levels still
 * come only from the analyzer rules; this just runs the existing steps in order.
 */
export function RepoAnalyzer() {
  const queryClient = useQueryClient();
  const [repo, setRepo] = useState("");
  const [login, setLogin] = useState("");
  const [steps, setSteps] = useState<Step[]>([]);
  const [results, setResults] = useState<ClaimView[] | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [running, setRunning] = useState(false);

  const update = (index: number, patch: Partial<Step>) =>
    setSteps((current) => current.map((s, i) => (i === index ? { ...s, ...patch } : s)));

  const run = async (e: FormEvent) => {
    e.preventDefault();
    const fullName = parseRepoName(repo);
    if (!fullName) {
      setProblem("Enter a GitHub repository as a link or as owner/name, for example octocat/Hello-World.");
      return;
    }
    const username = login.trim() || fullName.split("/")[0];
    setProblem(null);
    setResults(null);
    setRunning(true);
    setSteps([
      { label: `Check ${fullName} is public on GitHub`, state: "running" },
      { label: "Clone it read-only and record who wrote each file", state: "waiting" },
      { label: "Run ClaimCheck for each of your claims", state: "waiting" },
    ]);
    try {
      const added = await api<{ repo: SelectedRepo; jobId: number }>("/repos/public", {
        method: "POST",
        body: JSON.stringify({ fullName, login: username }),
      });
      update(0, { state: "done", detail: `Default branch ${added.repo.defaultBranch}` });
      update(1, { state: "running" });
      const ingest = await waitForJob(added.jobId);
      void queryClient.invalidateQueries({ queryKey: ["repos"] });
      if (ingest.status === "FAILED") {
        update(1, { state: "failed", detail: ingest.error ?? "Could not read the repository." });
        return;
      }
      const repos = await api<SelectedRepo[]>("/repos");
      const read = repos.find((r) => r.fullName.toLowerCase() === fullName.toLowerCase());
      update(1, { state: "done", detail: read ? `${read.filesAnalysed} files read` : undefined });

      update(2, { state: "running" });
      const claims = await api<ClaimView[]>("/claims");
      if (claims.length === 0) {
        update(2, { state: "done", detail: "You have no claims yet, so there is nothing to check against." });
        setResults([]);
        return;
      }
      let finished = 0;
      await Promise.all(
        claims.map(async (claim) => {
          const started = await api<{ jobId: number }>(`/claims/${claim.id}/analyze`, { method: "POST" });
          await waitForJob(started.jobId);
          finished += 1;
          update(2, { detail: `${finished} of ${claims.length} claims checked` });
        }),
      );
      const after = await api<ClaimView[]>("/claims");
      update(2, { state: "done", detail: `${claims.length} claims checked` });
      setResults(after);
      void queryClient.invalidateQueries({ queryKey: ["claims"] });
    } catch (err) {
      setSteps((current) => current.map((s) => (s.state === "running" ? { ...s, state: "failed" } : s)));
      setProblem(errorText(err));
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="border-t border-line p-4">
      <h3 className="text-base font-semibold">Analyze a public repository</h3>
      <p className="mt-0.5 text-sm text-muted">
        Paste a GitHub link. SkillProof reads it without the GitHub App, then checks it against every skill you claimed.
        Commits by the username you give count as yours; the viva then checks you understand them.
      </p>
      <form onSubmit={run} className="mt-3 grid gap-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_auto] sm:items-end" noValidate>
        <div>
          <Label htmlFor="public-repo">Repository link or owner/name</Label>
          <Input id="public-repo" className="mt-1 font-mono" placeholder="https://github.com/owner/name" value={repo}
            onChange={(e) => setRepo(e.target.value)} autoComplete="off" spellCheck={false} disabled={running} />
        </div>
        <div>
          <Label htmlFor="public-login">Your GitHub username</Label>
          <Input id="public-login" className="mt-1 font-mono" placeholder="defaults to the owner" value={login}
            onChange={(e) => setLogin(e.target.value)} autoComplete="off" spellCheck={false} disabled={running} />
        </div>
        <Button type="submit" disabled={running || repo.trim() === ""}>
          {running ? "Analyzing…" : "Analyze repository"}
        </Button>
      </form>
      <div className="mt-2"><FormError message={problem} /></div>

      {steps.length > 0 && (
        <ol className="mt-4 space-y-2" aria-live="polite">
          {steps.map((s) => (
            <li key={s.label} className="flex items-start gap-2.5 text-base">
              <StepIcon state={s.state} />
              <span className={cx(s.state === "waiting" && "text-muted")}>
                {s.label}
                {s.detail && <span className="block text-sm text-muted">{s.detail}</span>}
              </span>
            </li>
          ))}
        </ol>
      )}

      {results && results.length > 0 && (
        <div className="mt-4 overflow-x-auto rounded-sm border border-line">
          <table className="w-full min-w-[30rem] text-left text-base">
            <caption className="sr-only">What ClaimCheck found for each claim</caption>
            <thead>
              <tr className="border-b border-line bg-surface-2 text-sm text-muted">
                <th scope="col" className="px-3 py-2 font-medium">Claim</th>
                <th scope="col" className="px-3 py-2 font-medium">Strongest evidence</th>
                <th scope="col" className="px-3 py-2 text-right font-medium">Matches</th>
              </tr>
            </thead>
            <tbody>
              {results.map((c) => (
                <tr key={c.id} className="border-b border-line last:border-0">
                  <td className="px-3 py-2">
                    <Link to={`/app/claims/${c.id}`} className="sp-link font-medium">{c.skillName}</Link>
                  </td>
                  <td className="px-3 py-2">
                    {c.maxLevel ? <EvidenceLadder level={c.maxLevel} size="sm" /> : <span className="text-muted">No evidence found yet</span>}
                  </td>
                  <td className="px-3 py-2 text-right font-mono text-sm">{c.evidenceCount}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {results && results.length === 0 && (
        <p className="mt-3 text-base">
          <Link to="/app/claims" className="sp-link">Claim a skill</Link> and run the analysis again to see what this repository proves.
        </p>
      )}
    </div>
  );
}

function StepIcon({ state }: { state: StepState }) {
  const base = "mt-0.5 size-4 shrink-0";
  if (state === "done") return <Check aria-label="Done" className={cx(base, "text-supported")} strokeWidth={2.5} />;
  if (state === "failed") return <CircleAlert aria-label="Failed" className={cx(base, "text-danger")} />;
  if (state === "running") return <LoaderCircle aria-label="In progress" className={cx(base, "animate-spin text-accent motion-reduce:animate-none")} />;
  return <span aria-label="Waiting" className={cx(base, "grid place-items-center")}><span className="size-1.5 rounded-full bg-line-strong" /></span>;
}
