import { Inbox } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";
import { AppLayout, errorText } from "../../components/AppLayout";
import { Badge, Button, DataTable, EmptyState, ErrorNote, Input, Label, Loading, Panel, Select, VerdictPill, cx, type Column } from "../../design";
import { CLAIM_LEVELS } from "../../lib/intake";
import { useReviewMutations, useReviewQueue, type QueueItem } from "../../lib/review";

const levelLabel = (level: QueueItem["claimedLevel"]) => CLAIM_LEVELS.find((l) => l.value === level)?.label ?? level;

type Filter = "ALL" | "APPEAL" | "FLAGGED";

/** FR-FR-1: flagged cards and requests for review, oldest first. Students appear only by a pseudonym. */
export default function ReviewQueuePage() {
  const queue = useReviewQueue();
  const [filter, setFilter] = useState<Filter>("ALL");
  const all = [...(queue.data ?? [])].sort((a, b) => a.waitingSince.localeCompare(b.waitingSince));
  const appeals = all.filter((i) => i.why.includes("APPEAL"));
  const flagged = all.filter((i) => i.why.some((w) => w !== "APPEAL"));
  const rows = filter === "APPEAL" ? appeals : filter === "FLAGGED" ? flagged : all;

  const columns: Column<QueueItem>[] = [
    {
      key: "since",
      header: "Waiting since",
      render: (i) => <span className="whitespace-nowrap text-muted">{new Date(i.waitingSince).toLocaleString()}</span>,
    },
    { key: "student", header: "Student", render: (i) => <span className="font-mono text-sm whitespace-nowrap">{i.studentRef}</span> },
    {
      key: "claim",
      header: "Claim",
      render: (i) => (
        <span>
          <span className="font-medium">{i.skillName}</span>
          <span className="block text-sm text-muted">{levelLabel(i.claimedLevel)}</span>
        </span>
      ),
    },
    { key: "state", header: "System verdict", render: (i) => <VerdictPill state={i.state} /> },
    {
      key: "interval",
      header: "90% interval",
      align: "right",
      render: (i) => <span className="font-mono text-sm">{i.ciLow.toFixed(2)}–{i.ciHigh.toFixed(2)}</span>,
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
      header: "",
      align: "right",
      render: (i) => (
        <Link
          to={`/app/review/${i.verdictId}`}
          aria-label={`Review ${i.studentRef}, ${i.skillName}`}
          className="inline-flex h-8 items-center rounded-sm border border-line-strong px-3 text-sm font-medium hover:bg-surface-2"
        >
          Review
        </Link>
      ),
    },
  ];

  const tabs: { id: Filter; label: string; count: number }[] = [
    { id: "ALL", label: "All", count: all.length },
    { id: "APPEAL", label: "Student requests", count: appeals.length },
    { id: "FLAGGED", label: "Flagged by the rules", count: flagged.length },
  ];

  return (
    <AppLayout
      staffOnly
      width="wide"
      title="Review queue"
      intro="Cards the rules flagged (wide interval, conflicting signals, ungraded answers) and requests for review from students. Oldest first."
    >
      {queue.error && <ErrorNote message={errorText(queue.error)} />}
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 xl:grid-cols-[minmax(0,1fr)_18rem]">
        <Panel
          title="Waiting for review"
          flush
          actions={
            <div role="group" aria-label="Show" className="flex flex-wrap rounded-sm border border-line p-0.5">
              {tabs.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  aria-pressed={filter === t.id}
                  onClick={() => setFilter(t.id)}
                  className={cx(
                    "h-7 rounded-xs px-2.5 text-sm whitespace-nowrap",
                    filter === t.id ? "bg-surface-2 font-medium text-ink" : "text-muted hover:text-ink",
                  )}
                >
                  {t.label} <span className="ml-1 font-mono text-xs text-muted tabular">{t.count}</span>
                </button>
              ))}
            </div>
          }
        >
          {queue.isLoading ? (
            <Loading className="p-4" />
          ) : (
            <DataTable
              caption="Waiting for review"
              framed={false}
              columns={columns}
              rows={rows}
              rowKey={(i) => i.verdictId}
              empty={
                <EmptyState icon={<Inbox />} title="Nothing waiting for review." className="items-center text-center">
                  New flagged cards and student requests appear here.
                </EmptyState>
              }
            />
          )}
        </Panel>
        <ExtendTime />
      </div>
    </AppLayout>
  );
}

/** NFR-11 / D13: a student who needs more time tells faculty their viva number. */
function ExtendTime() {
  const { extend } = useReviewMutations();
  const [sessionId, setSessionId] = useState("");
  const [minutes, setMinutes] = useState("5");
  return (
    <Panel
      title="Extra time for a viva"
      description="Adds time to every question of a viva that is still open. The student sees the viva number on their viva page."
    >
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          extend.mutate({ sessionId: Number(sessionId), seconds: Number(minutes) * 60 });
        }}
      >
        <div>
          <Label htmlFor="extend-session">Viva number</Label>
          <Input
            id="extend-session"
            className="mt-1 font-mono"
            value={sessionId}
            onChange={(e) => setSessionId(e.target.value.replace(/\D/g, ""))}
            inputMode="numeric"
            required
          />
        </div>
        <div>
          <Label htmlFor="extend-minutes">Extra minutes per question</Label>
          <Select id="extend-minutes" className="mt-1 w-full" value={minutes} onChange={(e) => setMinutes(e.target.value)}>
            {["1", "2", "5", "10", "15"].map((m) => <option key={m} value={m}>{m}</option>)}
          </Select>
        </div>
        <Button type="submit" variant="secondary" className="w-full" disabled={!sessionId || extend.isPending}>Add time</Button>
      </form>
      <p role="status" className="mt-2 text-sm text-muted">
        {extend.data ? `Viva ${sessionId} now has ${Math.round(extend.data.timeExtensionS / 60)} extra minutes per question.` : ""}
      </p>
      <ErrorNote message={extend.error ? errorText(extend.error) : null} />
    </Panel>
  );
}
