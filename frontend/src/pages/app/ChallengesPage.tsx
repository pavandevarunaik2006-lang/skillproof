import { useState, type FormEvent } from "react";
import { Link, useParams, useSearchParams } from "react-router";
import { AppLayout, Section, errorText } from "../../components/AppLayout";
import { Badge, Button, Card } from "../../design";
import { useChallenge, useSkillChallenges, useTaskBridgeMutations, type AttemptView } from "../../lib/m4";
import { FormError } from "../auth/AuthLayout";

const BACK = <Link to="/app/taskbridge" className="text-accent underline-offset-4 hover:underline">← TaskBridge</Link>;

/** FR-TB-2: the practice challenges for one skill. Only challenges the sandbox checked are listed. */
export function SkillChallengesPage() {
  const skillCode = useParams().code ?? "";
  const language = useSearchParams()[0].get("language");
  const list = useSkillChallenges(skillCode, language);
  const { requestChallenge } = useTaskBridgeMutations();
  const data = list.data;

  return (
    <AppLayout studentOnly title={data ? `Practise ${data.skillName}` : "Practise"} intro={BACK}>
      {list.isLoading && <p className="text-muted">Loading…</p>}
      {list.error && <FormError message={errorText(list.error)} />}
      {data && (
        <Section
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
            <p className="text-muted">No challenges yet. Ask for one above.</p>
          )}
          <ul className="mt-3 space-y-2">
            {data.challenges.map((c) => (
              <li key={c.id}>
                <Link to={`/app/taskbridge/challenges/${c.id}`} className="font-medium underline">{c.title}</Link>
              </li>
            ))}
          </ul>
        </Section>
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
      title={data ? data.title : "Challenge"}
      intro={data ? <Link to={`/app/taskbridge/skills/${data.skillCode}?language=${data.language}`} className="text-accent underline-offset-4 hover:underline">← {data.skillName} challenges</Link> : BACK}
    >
      {challenge.isLoading && <p className="text-muted">Loading…</p>}
      {challenge.error && <FormError message={errorText(challenge.error)} />}
      {data && (
        <>
          <Section title="Task">
            <p className="whitespace-pre-line">{data.statement}</p>
            <p className="mt-3 text-sm text-muted">Practice only: runs here never change your EvidenceCards.</p>
          </Section>
          <Section title="Your code">
            <form onSubmit={onSubmit} className="space-y-3">
              <label htmlFor="challenge-code" className="block text-sm font-medium">{data.filePath}</label>
              <textarea
                id="challenge-code"
                value={draft}
                onChange={(e) => setContent(e.target.value)}
                rows={18}
                spellCheck={false}
                className="block w-full rounded-md border border-line bg-canvas p-3 font-mono text-[0.8125rem] leading-6 text-ink focus:border-accent focus:outline-none"
              />
              <FormError message={submitAttempt.error ? errorText(submitAttempt.error) : null} />
              <div className="flex gap-3">
                <Button type="submit" disabled={running || submitAttempt.isPending || !draft.trim()}>
                  {running ? "Running the tests…" : "Run hidden tests"}
                </Button>
                {content !== null && (
                  <Button type="button" variant="ghost" onClick={() => setContent(null)}>Reset to starter</Button>
                )}
              </div>
            </form>
          </Section>
          {data.attempts.length > 0 && (
            <Section title="Runs">
              <ol className="space-y-3">
                {data.attempts.map((a) => (
                  <AttemptLine key={a.id} attempt={a} />
                ))}
              </ol>
            </Section>
          )}
        </>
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
    <li>
      <Card className="p-4">
        <p className="text-sm">
          <Badge tone={tone}>{label}</Badge>
          <span className="ml-2 text-faint">{when}</span>
        </p>
        {attempt.output && (
          <pre className="mt-3 max-h-64 overflow-auto whitespace-pre-wrap rounded-md bg-canvas p-3 font-mono text-xs text-muted">{attempt.output}</pre>
        )}
      </Card>
    </li>
  );
}
