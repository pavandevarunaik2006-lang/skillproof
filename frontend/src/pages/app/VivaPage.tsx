import { useEffect, useState, type FormEvent } from "react";
import { Link, useParams } from "react-router";
import { AppLayout, Section, errorText } from "../../components/AppLayout";
import { CodeSnippet } from "../../components/CodeSnippet";
import { Badge, Button, ButtonLink } from "../../design";
import { RUBRIC, useViva, useVivaMutations, type AnswerResult, type CurrentQuestion, type ModifyView, type VivaView } from "../../lib/viva";
import { useScrollToHash } from "../../lib/useScrollToHash";
import { FormError } from "../auth/AuthLayout";

/**
 * FR-CV-1..5. A calm screen by design: no 3D, no animation, a plain-text timer. The student
 * answers one question at a time, then may try the modify task, then sees feedback.
 */
export default function VivaPage() {
  const sessionId = Number(useParams().id);
  const viva = useViva(sessionId);
  const view = viva.data;
  useScrollToHash(view?.status === "FINISHED");

  return (
    <AppLayout
      studentOnly
      title={view ? `CodeViva: ${view.skillName}` : "CodeViva"}
      intro={
        view && (
          <span className="flex flex-wrap items-center gap-3">
            <Link to={`/app/claims/${view.claimId}`} className="text-accent underline-offset-4 hover:underline">
              ← Back to the claim
            </Link>
            <span className="text-sm text-muted">Viva #{view.id}</span>
            {view.mode === "PRACTICE" ? (
              <Badge tone="accent">Practice: does not affect your verdict</Badge>
            ) : (
              <Badge>Assessed</Badge>
            )}
          </span>
        )
      }
    >
      {viva.error && <FormError message={errorText(viva.error)} />}
      {viva.isLoading && <p className="text-muted">Loading…</p>}
      {view && <VivaBody view={view} />}
    </AppLayout>
  );
}

function VivaBody({ view }: { view: VivaView }) {
  if (view.status === "PREPARING") {
    return (
      <Section title="Preparing your viva" description="Reading your code and writing questions about it. This usually takes under a minute.">
        <p role="status" className="text-muted">Preparing…</p>
      </Section>
    );
  }
  if (view.status === "FAILED") {
    return (
      <Section title="This viva could not be prepared" description={view.error ?? "Try again later."}>
        <ButtonLink to={`/app/claims/${view.claimId}`} variant="secondary">Back to the claim</ButtonLink>
      </Section>
    );
  }
  if (view.status === "FINISHED") return <Results view={view} />;
  if (view.current) return <QuestionStep key={view.current.id} view={view} question={view.current} />;
  return <ModifyStep view={view} />;
}

// ------------------------------------------------------------------ questions (FR-CV-2)

/** Seconds left, counted locally from what the server said, so a wrong device clock does not matter. */
function useCountdown(secondsLeft: number) {
  const [left, setLeft] = useState(secondsLeft);
  useEffect(() => {
    const end = Date.now() + secondsLeft * 1000;
    setLeft(secondsLeft);
    const timer = window.setInterval(() => setLeft(Math.max(0, Math.round((end - Date.now()) / 1000))), 1000);
    return () => window.clearInterval(timer);
  }, [secondsLeft]);
  return left;
}

export function formatClock(seconds: number) {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

function QuestionStep({ view, question }: { view: VivaView; question: CurrentQuestion }) {
  const { answer } = useVivaMutations(view.id);
  const [text, setText] = useState("");
  const left = useCountdown(question.secondsLeft);

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    answer.mutate({ questionId: question.id, answer: text });
  };

  return (
    <Section
      title={`Question ${question.position} of ${view.questionCount}`}
      description={`About ${question.filePath}, lines ${question.lineStart}–${question.lineEnd}. Answer in your own words; ${Math.round(question.timeLimitS / 60)} minutes per question.`}
      actions={<Timer left={left} />}
    >
      <div className="space-y-5">
        {question.snippet && (
          <CodeSnippet
            code={question.snippet}
            firstLine={question.snippetStart}
            highlight={[question.lineStart, question.lineEnd]}
            filePath={question.filePath}
          />
        )}
        <form onSubmit={onSubmit} className="space-y-3">
          <label htmlFor="viva-answer" className="block text-base font-medium text-text">{question.text}</label>
          <textarea
            id="viva-answer"
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={8}
            maxLength={10000}
            className="block w-full rounded-md border border-glass-border bg-bg p-3 text-text focus:border-cyan focus:outline-none"
          />
          {left === 0 && (
            <p className="text-sm text-muted">Time is up. You can still submit; the answer will be marked as late.</p>
          )}
          <FormError message={answer.error ? errorText(answer.error) : null} />
          <Button type="submit" disabled={answer.isPending}>
            {answer.isPending ? "Saving…" : question.position === view.questionCount ? "Submit last answer" : "Submit answer"}
          </Button>
        </form>
      </div>
    </Section>
  );
}

function Timer({ left }: { left: number }) {
  // Announce only at the one-minute mark and at zero, not every second (NFR-11).
  const announce = left === 60 ? "One minute left." : left === 0 ? "Time is up." : "";
  return (
    <div className="text-right">
      <p className="font-mono text-2xl tabular-nums text-text" aria-hidden="true">{formatClock(left)}</p>
      <p className="text-xs text-muted">{left > 0 ? "left" : "time is up"}</p>
      <span className="sr-only" aria-live="polite">{announce}</span>
    </div>
  );
}

// ------------------------------------------------------------------ modify task (FR-CV-4)

function ModifyStep({ view }: { view: VivaView }) {
  const { modify, finish } = useVivaMutations(view.id);
  const task = view.modify;
  const [content, setContent] = useState<string | null>(null);
  const draft = content ?? task?.original ?? "";
  const busy = task?.status === "RUNNING" || task?.status === "PREPARING";

  return (
    <>
      <Section title="Modify task" description="One small change to your own code, checked by hidden tests that run with no network.">
        {!task || task.status === "PREPARING" ? (
          <p role="status" className="text-muted">The modify task is still being prepared…</p>
        ) : task.status === "UNAVAILABLE" ? (
          <p className="text-muted">
            No modify task could be prepared for this code{task.unavailableReason ? ` (${task.unavailableReason.replace(/\.$/, "")})` : ""}.
            This does not count against you.
          </p>
        ) : (
          <div className="space-y-4">
            <p className="max-w-3xl text-text">{task.instruction}</p>
            {(task.status === "READY" || task.status === "RUNNING") && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  modify.mutate(draft);
                }}
                className="space-y-3"
              >
                <label htmlFor="modify-code" className="block text-sm font-medium">
                  {task.filePath}: edit the whole file
                </label>
                <textarea
                  id="modify-code"
                  value={draft}
                  onChange={(e) => setContent(e.target.value)}
                  rows={18}
                  spellCheck={false}
                  className="block w-full rounded-md border border-glass-border bg-bg p-3 font-mono text-[0.8125rem] leading-6 text-text focus:border-cyan focus:outline-none"
                />
                <FormError message={modify.error ? errorText(modify.error) : null} />
                <Button type="submit" disabled={busy || modify.isPending}>
                  {task.status === "RUNNING" ? "Running tests…" : "Run the hidden tests"}
                </Button>
              </form>
            )}
            <RunResult task={task} mode={view.mode} />
            {task.status === "DONE" && view.mode === "PRACTICE" && (
              <Button variant="secondary" onClick={() => modify.mutate(draft)} disabled={modify.isPending}>
                Try again
              </Button>
            )}
          </div>
        )}
      </Section>
      <Section title="Finish the viva" description="Your answers are graded one by one. You will see feedback for each answer once you finish.">
        <FormError message={finish.error ? errorText(finish.error) : null} />
        <Button onClick={() => finish.mutate()} disabled={finish.isPending || task?.status === "RUNNING"}>
          {finish.isPending ? "Finishing…" : "Finish viva"}
        </Button>
      </Section>
    </>
  );
}

function RunResult({ task, mode }: { task: ModifyView; mode: string }) {
  if (task.status === "RUNNING") return <p role="status" className="text-muted">Running the hidden tests…</p>;
  if (!task.summary) return null;
  return (
    <div className="space-y-2" role="status">
      {task.passed === true && <Badge tone="supported">Tests passed</Badge>}
      {task.passed === false && <Badge tone="weak">Tests did not pass</Badge>}
      <p className="text-muted">{task.summary}</p>
      {mode === "PRACTICE" && task.output && (
        <details>
          <summary className="cursor-pointer text-sm text-accent">Test output</summary>
          <pre className="mt-2 max-h-72 overflow-auto rounded-md border border-glass-border bg-bg p-3 font-mono text-xs whitespace-pre-wrap">
            {task.output}
          </pre>
        </details>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ results (US-4)

function Results({ view }: { view: VivaView }) {
  return (
    <>
      <Section
        title="Feedback on each answer"
        description="Each answer is scored 0–3 against the rubric. The highlighted quote is the part of your answer the grader relied on."
      >
        <ol className="space-y-6">
          {view.results.map((r) => (
            <ResultItem key={r.questionId} result={r} />
          ))}
        </ol>
      </Section>
      {view.modify && (
        <div id="modify-result">
          <Section title="Modify task">
            {view.modify.status === "DONE" ? (
              <RunResult task={view.modify} mode={view.mode} />
            ) : view.modify.status === "UNAVAILABLE" ? (
              <p className="text-muted">No modify task was available for this code. This does not count against you.</p>
            ) : (
              <p className="text-muted">Not attempted.</p>
            )}
          </Section>
        </div>
      )}
      <ButtonLink to={`/app/claims/${view.claimId}`} variant="secondary">Back to the claim</ButtonLink>
    </>
  );
}

function ResultItem({ result }: { result: AnswerResult }) {
  return (
    <li id={`answer-${result.position}`} className="space-y-2 border-b border-glass-border pb-6 last:border-0 last:pb-0">
      <p className="font-medium text-text">
        {result.position}. {result.question}
      </p>
      <p className="font-mono text-xs text-muted">
        {result.filePath}:{result.lineStart}–{result.lineEnd}
      </p>
      <blockquote className="rounded-md border border-glass-border bg-bg p-3 text-sm whitespace-pre-wrap text-text">
        {result.answer || <span className="text-muted">No answer given.</span>}
      </blockquote>
      <div className="flex flex-wrap items-center gap-2">
        <Grade result={result} />
        {result.late && <Badge tone="weak">Submitted after the time limit</Badge>}
      </div>
      {result.gradeStatus === "GRADED" && (
        <>
          {result.quote && (
            <p className="text-sm text-muted">
              Relied on: <mark className="rounded bg-[color-mix(in_srgb,var(--sp-cyan)_15%,transparent)] px-1 text-text">{result.quote}</mark>
            </p>
          )}
          {result.rationale && <p className="text-sm text-muted">{result.rationale}</p>}
        </>
      )}
    </li>
  );
}

function Grade({ result }: { result: AnswerResult }) {
  if (result.gradeStatus === "PENDING" || result.gradeStatus === null) return <Badge>Grading…</Badge>;
  if (result.gradeStatus === "FLAGGED") return <Badge tone="insufficient">Sent to faculty for marking</Badge>;
  const score = result.score ?? 0;
  return (
    <Badge tone={score >= 2 ? "supported" : "neutral"}>
      {score} of 3 · {RUBRIC[score]}
    </Badge>
  );
}
