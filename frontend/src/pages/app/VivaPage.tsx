import { useEffect, useState, type FormEvent } from "react";
import { useParams } from "react-router";
import { AppLayout, errorText } from "../../components/AppLayout";
import { CodeSnippet } from "../../components/CodeSnippet";
import { Badge, Button, ButtonLink, Loading, Notice, Panel, Textarea, cx } from "../../design";
import { RUBRIC, useViva, useVivaMutations, type AnswerResult, type CurrentQuestion, type ModifyView, type VivaView } from "../../lib/viva";
import { useScrollToHash } from "../../lib/useScrollToHash";
import { FormError } from "../auth/AuthLayout";

/**
 * FR-CV-1..5. An exam screen by design: no sidebar, no 3D, no animation, a plain-text timer. The
 * student answers one question at a time beside the code it is about, then may try the modify
 * task, then sees feedback.
 */
export default function VivaPage() {
  const sessionId = Number(useParams().id);
  const viva = useViva(sessionId);
  const view = viva.data;
  useScrollToHash(view?.status === "FINISHED");

  return (
    <AppLayout
      studentOnly
      focus
      width="wide"
      title={view ? `CodeViva: ${view.skillName}` : "CodeViva"}
      crumbs={
        view
          ? [{ label: "Claims", to: "/app/claims" }, { label: view.skillName, to: `/app/claims/${view.claimId}` }, { label: `Viva #${view.id}` }]
          : [{ label: "CodeViva" }]
      }
      intro={
        view && (
          <span className="flex flex-wrap items-center gap-2">
            {view.mode === "PRACTICE" ? (
              <Badge tone="accent">Practice: does not affect your verdict</Badge>
            ) : (
              <Badge>Assessed</Badge>
            )}
            <span className="text-sm">Viva #{view.id}. Tell faculty this number if you need more time.</span>
          </span>
        )
      }
    >
      {viva.error && <FormError message={errorText(viva.error)} />}
      {viva.isLoading && <Loading />}
      {view && <VivaBody view={view} />}
    </AppLayout>
  );
}

function VivaBody({ view }: { view: VivaView }) {
  if (view.status === "PREPARING") {
    return (
      <Panel title="Preparing your viva" description="Reading your code and writing questions about it. This usually takes under a minute.">
        <p role="status" className="text-muted">Preparing…</p>
      </Panel>
    );
  }
  if (view.status === "FAILED") {
    return (
      <Panel title="This viva could not be prepared" description={view.error ?? "Try again later."}>
        <ButtonLink to={`/app/claims/${view.claimId}`} variant="secondary">Back to the claim</ButtonLink>
      </Panel>
    );
  }
  if (view.status === "FINISHED") return <Results view={view} />;
  return (
    <>
      <Steps view={view} />
      {view.current ? <QuestionStep key={view.current.id} view={view} question={view.current} /> : <ModifyStep view={view} />}
    </>
  );
}

/** Where the student is: each question, then the modify task. Static; nothing moves. */
function Steps({ view }: { view: VivaView }) {
  const at = view.current ? view.current.position : view.questionCount + 1;
  const labels = [...Array.from({ length: view.questionCount }, (_, i) => `Question ${i + 1}`), "Modify task"];
  return (
    <ol aria-label="Viva progress" className="flex gap-1">
      {labels.map((label, i) => {
        const step = i + 1;
        const state = step < at ? "done" : step === at ? "current" : "todo";
        return (
          <li key={label} className="min-w-0 flex-1">
            <span
              aria-hidden="true"
              className={cx("block h-1 rounded-full", state === "todo" ? "bg-line-strong/60" : state === "current" ? "bg-accent" : "bg-ink/40")}
            />
            <span className={cx("mt-1.5 block truncate text-xs", state === "current" ? "font-medium text-ink" : "text-muted")}>
              {label}
              <span className="sr-only">{state === "done" ? " (done)" : state === "current" ? " (current)" : ""}</span>
            </span>
          </li>
        );
      })}
    </ol>
  );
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
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
      <div className="min-w-0 lg:sticky lg:top-6">
        {question.snippet ? (
          <CodeSnippet
            code={question.snippet}
            firstLine={question.snippetStart}
            highlight={[question.lineStart, question.lineEnd]}
            filePath={question.filePath}
            tall
          />
        ) : (
          <Notice>The code for this question is no longer available. Answer from what you remember of {question.filePath}.</Notice>
        )}
      </div>
      <Panel
        title={`Question ${question.position} of ${view.questionCount}`}
        description={
          <>
            About <span className="font-mono">{question.filePath}</span>, lines {question.lineStart}–{question.lineEnd} (marked).
            Answer in your own words; {Math.round(question.timeLimitS / 60)} minutes per question.
          </>
        }
        actions={<Timer left={left} />}
      >
        <form onSubmit={onSubmit} className="space-y-3">
          <label htmlFor="viva-answer" className="block text-md leading-relaxed font-medium">{question.text}</label>
          <Textarea
            id="viva-answer"
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={10}
            maxLength={10000}
            className="text-md"
          />
          {left === 0 && (
            <p className="text-sm text-weak">Time is up. You can still submit; the answer will be marked as late.</p>
          )}
          <FormError message={answer.error ? errorText(answer.error) : null} />
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs text-muted tabular">{text.length} / 10000</span>
            <Button type="submit" disabled={answer.isPending}>
              {answer.isPending ? "Saving…" : question.position === view.questionCount ? "Submit last answer" : "Submit answer"}
            </Button>
          </div>
        </form>
      </Panel>
    </div>
  );
}

function Timer({ left }: { left: number }) {
  // Announce only at the one-minute mark and at zero, not every second (NFR-11).
  const announce = left === 60 ? "One minute left." : left === 0 ? "Time is up." : "";
  return (
    <div className="text-right">
      <p className={cx("font-mono text-xl tabular", left <= 60 ? "text-weak" : "text-ink")} aria-hidden="true">{formatClock(left)}</p>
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
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <Panel title="Modify task" description="One small change to your own code, checked by hidden tests that run with no network.">
        {!task || task.status === "PREPARING" ? (
          <p role="status" className="text-muted">The modify task is still being prepared…</p>
        ) : task.status === "UNAVAILABLE" ? (
          <p className="text-muted">
            No modify task could be prepared for this code{task.unavailableReason ? ` (${task.unavailableReason.replace(/\.$/, "")})` : ""}.
            This does not count against you.
          </p>
        ) : (
          <div className="space-y-4">
            <p className="max-w-3xl text-md">{task.instruction}</p>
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
                <Textarea
                  id="modify-code"
                  value={draft}
                  onChange={(e) => setContent(e.target.value)}
                  rows={20}
                  spellCheck={false}
                  className="font-mono text-sm leading-6"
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
      </Panel>
      <Panel title="Finish the viva" description="Your answers are graded one by one. You will see feedback for each answer once you finish.">
        <FormError message={finish.error ? errorText(finish.error) : null} />
        <Button className="w-full" onClick={() => finish.mutate()} disabled={finish.isPending || task?.status === "RUNNING"}>
          {finish.isPending ? "Finishing…" : "Finish viva"}
        </Button>
      </Panel>
    </div>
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
          <pre className="mt-2 max-h-72 overflow-auto rounded-sm border border-line bg-surface-2 p-3 font-mono text-xs whitespace-pre-wrap">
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
      <Panel
        title="Feedback on each answer"
        description="Each answer is scored 0–3 against the rubric. The highlighted words are the part of your answer the grader relied on."
      >
        <ol className="divide-y divide-line">
          {view.results.map((r) => (
            <ResultItem key={r.questionId} result={r} />
          ))}
        </ol>
      </Panel>
      {view.modify && (
        <div id="modify-result">
          <Panel title="Modify task">
            {view.modify.status === "DONE" ? (
              <RunResult task={view.modify} mode={view.mode} />
            ) : view.modify.status === "UNAVAILABLE" ? (
              <p className="text-muted">No modify task was available for this code. This does not count against you.</p>
            ) : (
              <p className="text-muted">Not attempted.</p>
            )}
          </Panel>
        </div>
      )}
      <ButtonLink to={`/app/claims/${view.claimId}`} variant="secondary">Back to the claim</ButtonLink>
    </>
  );
}

/** The answer with the grader's quote highlighted where it occurs (the grader quotes it exactly, F3). */
function AnswerWithQuote({ answer, quote }: { answer: string; quote: string | null }) {
  const at = quote ? answer.indexOf(quote) : -1;
  if (!quote || at < 0) return <>{answer}</>;
  return (
    <>
      {answer.slice(0, at)}
      <mark className="sp-mark">{quote}</mark>
      {answer.slice(at + quote.length)}
    </>
  );
}

function ResultItem({ result }: { result: AnswerResult }) {
  const graded = result.gradeStatus === "GRADED";
  return (
    <li id={`answer-${result.position}`} className="grid scroll-mt-20 gap-4 py-5 first:pt-0 last:pb-0 md:grid-cols-[1fr_14rem]">
      <div className="min-w-0 space-y-2">
        <p className="font-medium">
          {result.position}. {result.question}
        </p>
        <p className="font-mono text-xs text-muted">
          {result.filePath}:{result.lineStart}–{result.lineEnd}
        </p>
        <blockquote className="rounded-sm border-l-2 border-line-strong bg-surface-2 px-3 py-2 text-base whitespace-pre-wrap">
          {result.answer ? (
            <AnswerWithQuote answer={result.answer} quote={graded ? result.quote : null} />
          ) : (
            <span className="text-muted">No answer given.</span>
          )}
        </blockquote>
        {graded && result.quote && !result.answer?.includes(result.quote) && (
          <p className="text-sm text-muted">
            Relied on: <mark className="sp-mark">{result.quote}</mark>
          </p>
        )}
        {graded && result.rationale && <p className="text-sm text-muted">{result.rationale}</p>}
      </div>
      <div className="flex flex-wrap content-start gap-2 md:flex-col md:items-start">
        <Grade result={result} />
        {result.late && <Badge tone="weak">Submitted after the time limit</Badge>}
      </div>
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
