import { useState } from "react";
import { AppLayout, errorText } from "../../components/AppLayout";
import { CodeSnippet } from "../../components/CodeSnippet";
import { Button, ChoiceRow, Label, Loading, Notice, Panel, Textarea, cx } from "../../design";
import { useMarking, type MarkItem } from "../../lib/review";
import { RUBRIC } from "../../lib/viva";
import { FormError } from "../auth/AuthLayout";

/**
 * FR-FR-3: blind double-marking. The marker sees the question, the code and the answer, never the
 * grader's score, another marker's score or who the student is. Marks feed the evaluation (M5) only.
 */
export default function MarkingPage() {
  const { next, stats } = useMarking();
  return (
    <AppLayout
      staffOnly
      width="wide"
      title="Double-marking"
      intro="Mark assessed answers against the rubric without seeing the automatic grade. Two faculty marks per answer are collected for the agreement study."
    >
      {stats.data && (
        <p className="text-sm text-muted">
          You have marked <span className="font-mono text-ink">{stats.data.markedByYou}</span> answers. Answers with at least one
          mark: <span className="font-mono text-ink">{stats.data.answersMarkedOnce}</span>; with {stats.data.marksPerAnswer}:{" "}
          <span className="font-mono text-ink">{stats.data.answersMarkedTwice}</span>.
        </p>
      )}
      {next.error && <FormError message={errorText(next.error)} />}
      {next.isLoading && <Loading />}
      {next.data === null && (
        <Panel title="Nothing left to mark">
          <p className="text-muted">Every finished assessed answer has enough marks, or you have marked them all.</p>
        </Panel>
      )}
      {next.data && <MarkForm key={next.data.answerId} item={next.data} />}
    </AppLayout>
  );
}

function MarkForm({ item }: { item: MarkItem }) {
  const { mark } = useMarking();
  const [score, setScore] = useState<number | null>(null);
  const [note, setNote] = useState("");
  return (
    <div className={cx("grid items-start gap-6", item.snippet ? "lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]" : "max-w-3xl")}>
      {item.snippet ? (
        <div className="min-w-0 lg:sticky lg:top-[calc(var(--sp-topbar)+1.5rem)]">
          <CodeSnippet code={item.snippet} firstLine={item.snippetStart} filePath={item.filePath}
            highlight={[item.lineStart, item.lineEnd]} tall />
        </div>
      ) : (
        <Notice>The code for this question is no longer available; mark the answer against the question alone.</Notice>
      )}
      <Panel title={`${item.skillName}: answer #${item.answerId}`} description={item.question}>
        <blockquote className="rounded-sm border-l-2 border-line-strong bg-surface-2 px-3 py-2 text-md whitespace-pre-wrap">
          {item.answer || <span className="text-muted">No answer given.</span>}
        </blockquote>
        <form
          className="mt-5 space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (score !== null) mark.mutate({ answerId: item.answerId, score, note: note.trim() });
          }}
        >
          <fieldset>
            <legend className="text-sm font-semibold">Score</legend>
            <div className="mt-2 space-y-1.5">
              {[0, 1, 2, 3].map((n) => (
                <ChoiceRow key={n} type="radio" name="mark" value={n} checked={score === n} onChange={() => setScore(n)}>
                  <span className="font-mono">{n}</span> · <span className="font-normal">{RUBRIC[n]}</span>
                </ChoiceRow>
              ))}
            </div>
          </fieldset>
          <div>
            <Label htmlFor="mark-note">Note (optional)</Label>
            <Textarea id="mark-note" className="mt-1" value={note} onChange={(e) => setNote(e.target.value)} rows={2} maxLength={2000} />
          </div>
          <FormError message={mark.error ? errorText(mark.error) : null} />
          <Button type="submit" className="w-full" disabled={score === null || mark.isPending}>Save and show the next answer</Button>
        </form>
      </Panel>
    </div>
  );
}
