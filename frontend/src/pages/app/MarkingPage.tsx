import { useState } from "react";
import { AppLayout, Section, errorText } from "../../components/AppLayout";
import { CodeSnippet } from "../../components/CodeSnippet";
import { Button } from "../../design";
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
      title="Double-marking"
      intro="Mark assessed answers against the rubric without seeing the automatic grade. Two faculty marks per answer are collected for the agreement study."
    >
      {stats.data && (
        <p className="text-sm text-muted">
          You have marked {stats.data.markedByYou} answers. Answers with at least one mark: {stats.data.answersMarkedOnce};
          with {stats.data.marksPerAnswer}: {stats.data.answersMarkedTwice}.
        </p>
      )}
      {next.error && <FormError message={errorText(next.error)} />}
      {next.isLoading && <p className="text-muted">Loading…</p>}
      {next.data === null && (
        <Section title="Nothing left to mark" description="Every finished assessed answer has enough marks, or you have marked them all." />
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
    <Section title={`${item.skillName}: answer #${item.answerId}`} description={item.question}>
      <div className="space-y-4">
        {item.snippet && (
          <CodeSnippet code={item.snippet} firstLine={item.snippetStart} filePath={item.filePath}
            highlight={[item.lineStart, item.lineEnd]} />
        )}
        <blockquote className="rounded-md border border-glass-border bg-bg p-3 text-sm whitespace-pre-wrap">
          {item.answer || <span className="text-muted">No answer given.</span>}
        </blockquote>
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (score !== null) mark.mutate({ answerId: item.answerId, score, note: note.trim() });
          }}
        >
          <fieldset>
            <legend className="text-sm font-bold">Score</legend>
            <div className="mt-2 space-y-1">
              {[0, 1, 2, 3].map((n) => (
                <label key={n} className="flex items-start gap-2 text-sm">
                  <input type="radio" name="mark" value={n} checked={score === n} onChange={() => setScore(n)} />
                  <span><strong>{n}</strong> · {RUBRIC[n]}</span>
                </label>
              ))}
            </div>
          </fieldset>
          <label className="flex flex-col gap-1 text-sm">
            Note (optional)
            <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} maxLength={2000}
              className="rounded-md border border-glass-border bg-bg p-2" />
          </label>
          <FormError message={mark.error ? errorText(mark.error) : null} />
          <Button type="submit" size="sm" disabled={score === null || mark.isPending}>Save and show the next answer</Button>
        </form>
      </div>
    </Section>
  );
}
