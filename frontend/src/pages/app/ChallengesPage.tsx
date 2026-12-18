import { useState, type FormEvent } from "react";
import { Link, useParams, useSearchParams } from "react-router";
import { AppLayout, errorText } from "../../components/AppLayout";
import { Badge, Button, EmptyState, Loading, Panel, Textarea } from "../../design";
import { useChallenge, useSkillChallenges, useTaskBridgeMutations, type AttemptView } from "../../lib/m4";
import { FormError } from "../auth/AuthLayout";

/** FR-TB-2: the practice challenges for one skill. Only challenges the sandbox checked are listed. */
export function SkillChallengesPage() {
  const skillCode = useParams().code ?? "";
  const language = useSearchParams()[0].get("language");
  const list = useSkillChallenges(skillCode, language);
  const { requestChallenge } = useTaskBridgeMutations();
  const data = list.data;

  return (
    <AppLayout
      studentOnly
      title={data ? `Practise ${data.skillName}` : "Practise"}
      crumbs={[{ label: "TaskBridge", to: "/app/taskbridge" }, { label: data ? data.skillName : "Practise" }]}
    >
      {list.isLoading && <Loading />}
      {list.error && <FormError message={errorText(list.error)} />}
      {data && (
        <Panel
          title="Challenges"
          description="Each challenge is a small task with hidden tests. A challenge is shown only after the sandbox confirmed its tests fail on the starter code and pass on a working answer."
          actions={
            data.canRequestMore && (
              <Button
                variant="secondary"
                disabled={data.generating || requestChallenge.isPending}
                onClick={() => requestChallenge.mutate({ skillCode, language: data.language })}
              >
                {data.generating ? "Writing a challenge…" : "New challenge"}
              </Button>
            )
          }
        >
          <FormError message={requestChallenge.error ? errorText(requestChallenge.error) : null} />
          {data.generating && (
            <p className="text-sm text-muted" role="status">
              A new challenge is being written and checked in the sandbox. This can take a minute.
            </p>
          )}
          {data.challenges.length === 0 && !data.generating && (
            <EmptyState title="No challenges yet" className="px-0">Ask for one with “New challenge”.</EmptyState>
          )}
          {data.challenges.length > 0 && (
            <ul className="mt-1 divide-y divide-line border-y border-line">
              {data.challenges.map((c) => (
                <li key={c.id} className="flex items-center justify-between gap-3 py-2.5">
                  <Link to={`/app/taskbridge/challenges/${c.id}`} className="sp-link font-medium">{c.title}</Link>
                  <span className="text-sm text-muted">Tests checked in the sandbox</span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      )}
    </AppLayout>
  );
}

/** One challenge: statement, starter code to edit, and the result of each run of the hidden tests. */
export function ChallengePage() {
  const id = Number(useParams().id);
  const challenge = useChallenge(id);
  const { submitAttempt } = useTaskBridgeMutations();
  const [content, setContent] = useState<string | null>(null);
  const data = challenge.data;
  const running = data?.attempts.some((a) => a.status === "RUNNING") ?? false;
  const draft = content ?? data?.starter ?? "";

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (draft.trim()) submitAttempt.mutate({ challengeId: id, content: draft });
  };

  return (
    <AppLayout
      studentOnly
      width="wide"
      title={data ? data.title : "Challenge"}
      crumbs={[
        { label: "TaskBridge", to: "/app/taskbridge" },
        ...(data ? [{ label: data.skillName, to: `/app/taskbridge/skills/${data.skillCode}?language=${data.language}` }] : []),
        { label: data ? data.title : "Challenge" },
      ]}
    >
      {challenge.isLoading && <Loading />}
      {challenge.error && <FormError message={errorText(challenge.error)} />}
      {data && (
        <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
          <div className="min-w-0 space-y-6">
            <Panel title="Task">
              <p className="max-w-prose text-md whitespace-pre-line">{data.statement}</p>
              <p className="mt-3 text-sm text-muted">Practice only: runs here never change your EvidenceCards.</p>
            </Panel>
            {data.attempts.length > 0 && (
              <Panel title="Runs" flush>
                <ol className="divide-y divide-line">
                  {data.attempts.map((a) => (
                    <AttemptLine key={a.id} attempt={a} />
                  ))}
                </ol>
              </Panel>
            )}
          </div>
          <Panel title="Your code">
            <form onSubmit={onSubmit} className="space-y-3">
              <label htmlFor="challenge-code" className="block font-mono text-sm font-medium">{data.filePath}</label>
              <Textarea
                id="challenge-code"
                value={draft}
                onChange={(e) => setContent(e.target.value)}
                rows={22}
                spellCheck={false}
                className="font-mono text-sm leading-6"
              />
              <FormError message={submitAttempt.error ? errorText(submitAttempt.error) : null} />
              <div className="flex gap-2">
                <Button type="submit" disabled={running || submitAttempt.isPending || !draft.trim()}>
                  {running ? "Running the tests…" : "Run hidden tests"}
                </Button>
                {content !== null && (
                  <Button type="button" variant="ghost" onClick={() => setContent(null)}>Reset to starter</Button>
                )}
              </div>
            </form>
          </Panel>
        </div>
      )}
    </AppLayout>
  );
}

function AttemptLine({ attempt }: { attempt: AttemptView }) {
  const when = new Date(attempt.createdAt).toLocaleString();
  let label = "Running…";
  let tone: "neutral" | "supported" | "weak" = "neutral";
  if (attempt.status === "DONE") {
    if (attempt.runStatus === "error") label = "Could not run (sandbox unavailable). Try again later.";
    else if (attempt.passed) [label, tone] = ["All hidden tests passed", "supported"];
    else [label, tone] = ["Some hidden tests did not pass yet", "weak"];
  }
  return (
    <li className="px-4 py-3">
      <p className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <Badge tone={tone}>{label}</Badge>
        <span className="text-muted">{when}</span>
      </p>
      {attempt.output && (
        <pre className="mt-2 max-h-64 overflow-auto rounded-sm bg-surface-2 p-3 font-mono text-xs whitespace-pre-wrap text-muted">{attempt.output}</pre>
      )}
    </li>
  );
}
