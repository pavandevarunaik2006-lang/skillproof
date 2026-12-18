import { useState } from "react";
import { useParams } from "react-router";
import { AppLayout, errorText } from "../../components/AppLayout";
import { CodeSnippet } from "../../components/CodeSnippet";
import { EvidenceCard } from "../../components/EvidenceCard";
import { EvidenceTable } from "../../components/EvidenceTable";
import { Badge, Button, ChoiceRow, Label, Loading, Notice, Panel, Select, Textarea, VerdictPill, verdictLabel } from "../../design";
import { useEvidence } from "../../lib/intake";
import {
  useReviewDetail,
  useReviewMutations,
  type AnswerDetail,
  type ModifyDetail,
  type ObservationView,
  type ReviewDetail,
  type VerdictStateName,
} from "../../lib/review";
import { useScrollToHash } from "../../lib/useScrollToHash";
import { RUBRIC } from "../../lib/viva";
import { FormError } from "../auth/AuthLayout";

const STATES: VerdictStateName[] = ["SUPPORTED", "WEAK", "INSUFFICIENT"];
const MIN_NOTE = 10;

/**
 * FR-FR-1 / FR-FR-2: everything about one verdict (evidence, answers with the grader's quotes,
 * the patch and the test log) and the confirm / override form. Calm: no 3D, no motion.
 */
export default function ReviewDetailPage() {
  const verdictId = Number(useParams().id);
  const detail = useReviewDetail(verdictId);
  const data = detail.data;
  useScrollToHash(Boolean(data));

  return (
    <AppLayout
      staffOnly
      width="wide"
      title={data ? `Review: ${data.card.skillName}` : "Review"}
      crumbs={[{ label: "Review queue", to: "/app/review" }, { label: data ? `${data.studentRef}, ${data.card.skillName}` : "Review" }]}
      intro={data && <span className="font-mono text-sm">{data.studentRef}</span>}
    >
      {detail.error && <FormError message={errorText(detail.error)} />}
      {detail.isLoading && <Loading />}
      {data && <ReviewBody detail={data} verdictId={verdictId} />}
    </AppLayout>
  );
}

function reviewLink(o: ObservationView): string | undefined {
  if (o.sourceId == null) return undefined;
  if (o.kind === "CODE") return `#evidence-${o.sourceId}`;
  if (o.kind === "VIVA_ANSWER") return `#answer-detail-${o.sourceId}`;
  return "#modify-detail";
}

function ReviewBody({ detail, verdictId }: { detail: ReviewDetail; verdictId: number }) {
  const evidence = useEvidence(detail.card.claimId);
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
      <div className="min-w-0 space-y-6">
        {!detail.latest && (
          <Notice tone="weak">
            The inputs changed after this verdict was computed. Decisions can only be made on the latest verdict.
          </Notice>
        )}
        {detail.openAppeal && (
          <Panel title="Student's request for review" description={`Sent ${new Date(detail.openAppeal.createdAt).toLocaleString()}`}>
            <p className="max-w-prose text-md whitespace-pre-line">{detail.openAppeal.reason}</p>
          </Panel>
        )}
        <Panel title="EvidenceCard" description="As the student sees it, for the verdict under review.">
          <EvidenceCard card={{ ...detail.card, verdict: detail.verdict }} linkFor={reviewLink} />
        </Panel>
        {evidence.data && (
          <Panel title="Evidence" flush>
            <EvidenceTable items={evidence.data.items} analysed />
          </Panel>
        )}
        <Panel title="Viva answers" description="The grader's score, the quote it relied on and its rationale. Score flagged answers here.">
          {detail.answers.length === 0 ? (
            <p className="text-muted">No assessed viva counted for this verdict.</p>
          ) : (
            <ol className="divide-y divide-line">
              {detail.answers.map((a) => <AnswerReview key={a.answerId} answer={a} verdictId={verdictId} />)}
            </ol>
          )}
        </Panel>
        {detail.modify && <ModifyReview task={detail.modify} />}
      </div>
      <div className="xl:sticky xl:top-[calc(var(--sp-topbar)+1.5rem)]">
        <Decision detail={detail} verdictId={verdictId} />
      </div>
    </div>
  );
}

function AnswerReview({ answer, verdictId }: { answer: AnswerDetail; verdictId: number }) {
  return (
    <li id={`answer-detail-${answer.answerId}`} className="scroll-mt-20 space-y-3 py-6 first:pt-0 last:pb-0">
      <p className="font-medium">{answer.position}. {answer.question}</p>
      {answer.snippet && (
        <CodeSnippet code={answer.snippet} firstLine={answer.snippetStart} filePath={answer.filePath}
          highlight={[answer.lineStart, answer.lineEnd]} />
      )}
      <blockquote className="rounded-sm border-l-2 border-line-strong bg-surface-2 px-3 py-2 text-base whitespace-pre-wrap">
        {answer.answer || <span className="text-muted">No answer given.</span>}
      </blockquote>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        {answer.gradeStatus === "GRADED" && answer.llmScore !== null && (
          <Badge>Grader: {answer.llmScore} / 3 · {RUBRIC[answer.llmScore]}</Badge>
        )}
        {answer.gradeStatus === "FLAGGED" && <Badge tone="weak">Grade flagged</Badge>}
        {answer.gradeStatus === "PENDING" && <Badge>Grading</Badge>}
        {answer.facultyScore !== null && <Badge tone="accent">Faculty: {answer.facultyScore} / 3</Badge>}
        {answer.late && <Badge tone="weak">After the time limit</Badge>}
      </div>
      {answer.llmQuote && (
        <p className="text-sm text-muted">
          Relied on: <mark className="sp-mark">{answer.llmQuote}</mark>
        </p>
      )}
      {answer.llmRationale && <p className="text-sm text-muted">{answer.llmRationale}</p>}
      {answer.gradeNote && <p className="text-sm text-muted">Why it was flagged: {answer.gradeNote}</p>}
      {answer.gradeStatus === "FLAGGED" && answer.facultyScore === null && (
        <ScoreForm answerId={answer.answerId} verdictId={verdictId} />
      )}
    </li>
  );
}

function ScoreForm({ answerId, verdictId }: { answerId: number; verdictId: number }) {
  const { score } = useReviewMutations(verdictId);
  const [value, setValue] = useState<number | null>(null);
  return (
    <form
      className="space-y-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (value !== null) score.mutate({ answerId, score: value });
      }}
    >
      <fieldset>
        <legend className="text-sm font-semibold">Your score against the rubric</legend>
        <div className="mt-2 space-y-1.5">
          {[0, 1, 2, 3].map((n) => (
            <ChoiceRow key={n} type="radio" name={`score-${answerId}`} value={n} checked={value === n} onChange={() => setValue(n)}>
              <span className="font-mono">{n}</span> · <span className="font-normal">{RUBRIC[n]}</span>
            </ChoiceRow>
          ))}
        </div>
      </fieldset>
      <FormError message={score.error ? errorText(score.error) : null} />
      <Button size="sm" type="submit" disabled={value === null || score.isPending}>Save score</Button>
    </form>
  );
}

function ModifyReview({ task }: { task: ModifyDetail }) {
  return (
    <div id="modify-detail">
      <Panel title="Modify task" description={task.instruction ?? task.unavailableReason ?? "No task."}>
        <div className="space-y-4 text-sm">
          <p>
            Result: <strong>{task.summary ?? (task.status === "UNAVAILABLE" ? "No task available" : "Not attempted")}</strong>
            {task.runStatus && <span className="text-muted"> ({task.runStatus})</span>}
          </p>
          {task.patch && (
            <div>
              <h3 className="font-semibold">Student's change (<span className="font-mono">{task.filePath}</span>)</h3>
              <pre className="mt-2 max-h-96 overflow-auto rounded-sm border border-line bg-surface-2 p-3 font-mono text-xs">{task.patch}</pre>
            </div>
          )}
          {task.output && (
            <div>
              <h3 className="font-semibold">Test output</h3>
              <pre className="mt-2 max-h-96 overflow-auto rounded-sm border border-line bg-surface-2 p-3 font-mono text-xs">{task.output}</pre>
            </div>
          )}
          {task.logRef && <p className="text-xs text-muted">Full log in the AI service workspace: <code>{task.logRef}</code></p>}
        </div>
      </Panel>
    </div>
  );
}

function Decision({ detail, verdictId }: { detail: ReviewDetail; verdictId: number }) {
  const { decide } = useReviewMutations(verdictId);
  const [action, setAction] = useState<"CONFIRM" | "OVERRIDE">("CONFIRM");
  const [newState, setNewState] = useState<VerdictStateName>(detail.verdict.systemState);
  const [note, setNote] = useState("");
  const tooShort = note.trim().length < MIN_NOTE;

  return (
    <Panel title="Decision" description="Confirm the system verdict or replace it. Both are kept; the note is shown to the student.">
      <p className="mb-4 flex flex-wrap items-center gap-2 text-sm">
        <span className="text-muted">System verdict</span>
        <VerdictPill state={detail.verdict.systemState} />
      </p>
      {detail.history.length > 0 && (
        <ul className="mb-5 space-y-2 text-sm">
          {detail.history.map((h) => (
            <li key={h.reviewId} className="rounded-sm border border-line bg-surface-2 p-3">
              <p className="font-medium">
                {new Date(h.at).toLocaleString()}: {h.action === "CONFIRM" ? "confirmed" : "changed to"} {verdictLabel(h.newState)}
              </p>
              <p className="mt-1 whitespace-pre-line text-muted">{h.note}</p>
            </li>
          ))}
        </ul>
      )}
      {detail.latest && (
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (tooShort) return;
            decide.mutate(action === "CONFIRM" ? { action, note: note.trim() } : { action, newState, note: note.trim() },
              { onSuccess: () => setNote("") });
          }}
        >
          <fieldset className="space-y-1.5">
            <legend className="mb-1.5 text-sm font-semibold">Action</legend>
            <ChoiceRow type="radio" name="action" checked={action === "CONFIRM"} onChange={() => setAction("CONFIRM")}>
              Confirm: {verdictLabel(detail.verdict.systemState)}
            </ChoiceRow>
            <ChoiceRow type="radio" name="action" checked={action === "OVERRIDE"} onChange={() => setAction("OVERRIDE")}>
              Override
            </ChoiceRow>
          </fieldset>
          {action === "OVERRIDE" && (
            <div>
              <Label htmlFor="decision-state">New verdict</Label>
              <Select id="decision-state" className="mt-1 w-full" value={newState} onChange={(e) => setNewState(e.target.value as VerdictStateName)}>
                {STATES.map((s) => <option key={s} value={s}>{verdictLabel(s)}</option>)}
              </Select>
            </div>
          )}
          <div>
            <Label htmlFor="decision-note">Note (required, at least {MIN_NOTE} characters)</Label>
            <Textarea id="decision-note" className="mt-1" value={note} onChange={(e) => setNote(e.target.value)} rows={4} maxLength={4000} />
          </div>
          <FormError message={decide.error ? errorText(decide.error) : null} />
          <Button type="submit" className="w-full" disabled={tooShort || decide.isPending}>Save decision</Button>
        </form>
      )}
    </Panel>
  );
}
