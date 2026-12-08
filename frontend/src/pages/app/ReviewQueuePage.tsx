import { useState } from "react";
import { Link } from "react-router";
import { AppLayout, Section, errorText } from "../../components/AppLayout";
import { Badge, Button, DataTable, VerdictPill, type Column } from "../../design";
import { CLAIM_LEVELS } from "../../lib/intake";
import { useReviewMutations, useReviewQueue, type QueueItem } from "../../lib/review";
import { FormError } from "../auth/AuthLayout";

const levelLabel = (level: QueueItem["claimedLevel"]) => CLAIM_LEVELS.find((l) => l.value === level)?.label ?? level;

/** FR-FR-1: flagged cards and requests for review, oldest first. Students appear only by a pseudonym. */
export default function ReviewQueuePage() {
  const queue = useReviewQueue();
  const columns: Column<QueueItem>[] = [
    { key: "since", header: "Waiting since", render: (i) => new Date(i.waitingSince).toLocaleString() },
    { key: "student", header: "Student", render: (i) => <span className="font-mono text-xs">{i.studentRef}</span> },
    { key: "claim", header: "Claim", render: (i) => <>{i.skillName} · {levelLabel(i.claimedLevel)}</> },
    { key: "state", header: "System verdict", render: (i) => <VerdictPill state={i.state} /> },
    {
      key: "interval",
      header: "90% interval",
      render: (i) => <span className="font-mono text-xs tabular-nums">{i.ciLow.toFixed(2)}–{i.ciHigh.toFixed(2)}</span>,
    },
    {
      key: "why",
      header: "Why",
      render: (i) => (
        <span className="flex flex-wrap gap-1">
          {i.why.map((w) => (
            <Badge key={w} tone={w === "APPEAL" ? "accent" : "neutral"}>{w === "APPEAL" ? "Student request" : "Flagged"}</Badge>
          ))}
        </span>
      ),
    },
    {
      key: "open",
      header: "Action",
      render: (i) => (
        <Link to={`/app/review/${i.verdictId}`} aria-label={`Review ${i.studentRef}, ${i.skillName}`}
          className="text-accent underline-offset-4 hover:underline">
          Review
        </Link>
      ),
    },
  ];

  return (
    <AppLayout
      staffOnly
      title="Review queue"
      intro="Cards the rules flagged (wide interval, conflicting signals, ungraded answers) and requests for review from students. Oldest first."
    >
      {queue.error && <FormError message={errorText(queue.error)} />}
      {queue.isLoading && <p className="text-muted">Loading…</p>}
      {queue.data && (
        <DataTable caption="Waiting for review" columns={columns} rows={queue.data} rowKey={(i) => i.verdictId}
          empty="Nothing waiting for review." />
      )}
      <ExtendTime />
    </AppLayout>
  );
}

/** NFR-11 / D13: a student who needs more time tells faculty their viva number. */
function ExtendTime() {
  const { extend } = useReviewMutations();
  const [sessionId, setSessionId] = useState("");
  const [minutes, setMinutes] = useState("5");
  return (
    <Section
      title="Extra time for a viva"
      description="Adds time to every question of a viva that is still open. The student sees the viva number on their viva page."
    >
      <form
        className="flex flex-wrap items-end gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          extend.mutate({ sessionId: Number(sessionId), seconds: Number(minutes) * 60 });
        }}
      >
        <label className="flex flex-col gap-1 text-sm">
          Viva number
          <input value={sessionId} onChange={(e) => setSessionId(e.target.value.replace(/\D/g, ""))} inputMode="numeric"
            required className="w-32 rounded-md border border-glass-border bg-bg p-2" />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          Extra minutes per question
          <select value={minutes} onChange={(e) => setMinutes(e.target.value)} className="rounded-md border border-glass-border bg-bg p-2">
            {["1", "2", "5", "10", "15"].map((m) => <option key={m} value={m}>{m}</option>)}
          </select>
        </label>
        <Button size="sm" type="submit" disabled={!sessionId || extend.isPending}>Add time</Button>
      </form>
      <p role="status" className="mt-2 text-sm text-muted">
        {extend.data ? `Viva ${sessionId} now has ${Math.round(extend.data.timeExtensionS / 60)} extra minutes per question.` : ""}
      </p>
      <FormError message={extend.error ? errorText(extend.error) : null} />
    </Section>
  );
}
