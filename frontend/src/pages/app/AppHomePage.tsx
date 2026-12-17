import { Check, Circle, Inbox } from "lucide-react";
import { Link } from "react-router";
import { AppLayout, errorText } from "../../components/AppLayout";
import { ClaimsTable, claimStates } from "../../components/ClaimsTable";
import {
  ButtonLink,
  DataTable,
  EmptyState,
  ErrorNote,
  Loading,
  Panel,
  VerdictPill,
  cx,
  type Column,
} from "../../design";
import { useAuth } from "../../lib/auth";
import { useClaims, useDocuments, useSelectedRepos, type ClaimView } from "../../lib/intake";
import { useMyBadges, useSkillGraph, type NodeState } from "../../lib/m4";
import { useMarking, useReviewQueue, type QueueItem } from "../../lib/review";

/** Signed-in home: what the student has, and the next thing to do. Faculty see their queues. */
export default function AppHomePage() {
  const { me } = useAuth();
  const isStudent = me?.user.role === "STUDENT";
  return (
    <AppLayout title="Overview" intro={me ? `Signed in as ${me.user.name} (${me.user.email}).` : undefined}>
      {me && (isStudent ? <StudentHome consent={me.consentGranted} /> : <StaffHome />)}
    </AppLayout>
  );
}

// ------------------------------------------------------------------ student

function StudentHome({ consent }: { consent: boolean }) {
  const claims = useClaims();
  const repos = useSelectedRepos();
  const docs = useDocuments();
  const graph = useSkillGraph();
  const badges = useMyBadges();

  const stateOf = claimStates(graph.data?.nodes);
  const claimList = claims.data ?? [];
  const readyRepos = (repos.data ?? []).filter((r) => r.status === "READY").length;
  const sources = (repos.data?.length ?? 0) + (docs.data?.length ?? 0);
  const pending = (badges.data ?? []).flatMap((b) => b.requests.filter((r) => r.status === "PENDING").map((r) => ({ badge: b, request: r })));

  const steps = [
    { done: consent, label: "Give consent", detail: "Nothing is read before this.", to: "/consent" },
    { done: sources > 0, label: "Add a repository or document", detail: "Only what you choose is read.", to: "/app/evidence" },
    { done: claimList.length > 0, label: "Claim a skill", detail: "Write it the way you would on a CV.", to: "/app/claims" },
    { done: claimList.some((c) => c.analyzedAt), label: "Run ClaimCheck on a claim", detail: "Finds the code that uses the skill.", to: "/app/claims" },
    {
      done: [...stateOf.values()].some((s) => s && s !== "NOT_ASSESSED"),
      label: "Take an assessed viva",
      detail: "Explain and change your own code.",
      to: "/app/claims",
    },
  ];
  const setupDone = steps.every((s) => s.done);

  return (
    <div className="grid gap-6 xl:grid-cols-[1fr_18rem]">
      <div className="min-w-0 space-y-6">
        {!setupDone && <SetupChecklist steps={steps} />}
        <ClaimsOverview
          claims={claimList}
          loading={claims.isLoading}
          error={claims.error}
          stateOf={stateOf}
          canClaim={consent}
        />
      </div>
      <div className="space-y-6">
        <Panel title="Evidence sources" actions={<Link to="/app/evidence" className="sp-link text-sm">Manage</Link>}>
          {repos.isLoading || docs.isLoading ? (
            <Loading lines={2} />
          ) : (
            <dl className="space-y-2 text-base">
              <div className="flex justify-between gap-4">
                <dt className="text-muted">Repositories read</dt>
                <dd className="font-mono tabular">{readyRepos} of {repos.data?.length ?? 0}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-muted">Documents</dt>
                <dd className="font-mono tabular">{docs.data?.length ?? 0}</dd>
              </div>
            </dl>
          )}
        </Panel>
        <Panel title="Re-check requests" actions={<Link to="/app/badges" className="sp-link text-sm">Badges</Link>}>
          {pending.length === 0 ? (
            <p className="text-sm text-muted">No one is waiting on you. Requests from people who open your badge links appear here.</p>
          ) : (
            <ul className="space-y-2">
              {pending.map(({ badge, request }) => (
                <li key={request.id} className="flex items-center justify-between gap-3 text-base">
                  <span>{badge.skillName}</span>
                  <span className="text-sm text-muted">{new Date(request.requestedAt).toLocaleDateString()}</span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </div>
  );
}

function SetupChecklist({ steps }: { steps: { done: boolean; label: string; detail: string; to: string }[] }) {
  const firstOpen = steps.findIndex((s) => !s.done);
  const done = steps.filter((s) => s.done).length;
  return (
    <Panel title="Get your first skill verified" description={`${done} of ${steps.length} steps done.`}>
      <ol className="space-y-1">
        {steps.map((s, i) => (
          <li key={s.label} className={cx("flex items-start gap-3 rounded-sm px-2 py-2", i === firstOpen && "bg-accent-soft")}>
            <span
              aria-hidden="true"
              className={cx(
                "mt-0.5 grid size-5 shrink-0 place-items-center rounded-full border",
                s.done ? "border-supported bg-supported text-surface" : "border-line-strong text-faint",
              )}
            >
              {s.done ? <Check className="size-3" strokeWidth={3} /> : <Circle className="size-1.5 fill-current" />}
            </span>
            <span className="min-w-0 flex-1">
              <span className={cx("block font-medium", s.done && "text-muted line-through decoration-line-strong")}>
                {s.label}
                <span className="sr-only">{s.done ? " (done)" : " (to do)"}</span>
              </span>
              {!s.done && <span className="block text-sm text-muted">{s.detail}</span>}
            </span>
            {i === firstOpen && (
              <ButtonLink to={s.to} size="sm">
                Start
              </ButtonLink>
            )}
          </li>
        ))}
      </ol>
    </Panel>
  );
}

function ClaimsOverview({ claims, loading, error, stateOf, canClaim }: {
  claims: ClaimView[];
  loading: boolean;
  error: unknown;
  stateOf: Map<number, NodeState>;
  canClaim: boolean;
}) {
  return (
    <Panel
      title="Your claims"
      flush
      actions={canClaim && <ButtonLink to="/app/claims" size="sm" variant="secondary">Add a claim</ButtonLink>}
    >
      {error ? (
        <ErrorNote message={errorText(error)} className="m-4" />
      ) : loading ? (
        <Loading className="p-4" />
      ) : claims.length === 0 ? (
        <EmptyState
          title="No claims yet"
          actions={canClaim && <ButtonLink to="/app/claims" size="sm">Claim a skill</ButtonLink>}
        >
          Claim the skills you want verified. Each claim is checked against the code you chose to share.
        </EmptyState>
      ) : (
        <ClaimsTable claims={claims} stateOf={stateOf} />
      )}
    </Panel>
  );
}

// ------------------------------------------------------------------ faculty

function StaffHome() {
  const queue = useReviewQueue();
  const { stats } = useMarking();
  const items = queue.data ?? [];
  const appeals = items.filter((i) => i.why.includes("APPEAL")).length;
  const oldest = items.length ? items.reduce((a, b) => (a.waitingSince < b.waitingSince ? a : b)) : null;

  const columns: Column<QueueItem>[] = [
    { key: "student", header: "Student", render: (i) => <span className="font-mono text-sm whitespace-nowrap">{i.studentRef}</span> },
    { key: "claim", header: "Claim", render: (i) => i.skillName },
    { key: "state", header: "System verdict", render: (i) => <VerdictPill state={i.state} /> },
    { key: "since", header: "Waiting since", render: (i) => <span className="text-muted">{new Date(i.waitingSince).toLocaleDateString()}</span> },
    {
      key: "open",
      header: "",
      align: "right",
      render: (i) => (
        <Link to={`/app/review/${i.verdictId}`} className="sp-link text-sm" aria-label={`Review ${i.studentRef}, ${i.skillName}`}>
          Review
        </Link>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <section aria-label="Your work at a glance" className="grid gap-px overflow-hidden rounded-md border border-line bg-line sm:grid-cols-2 lg:grid-cols-4">
        <Figure label="Waiting for review" value={queue.isLoading ? "…" : String(items.length)} />
        <Figure label="Student requests among them" value={queue.isLoading ? "…" : String(appeals)} />
        <Figure label="Oldest waiting since" value={oldest ? new Date(oldest.waitingSince).toLocaleDateString() : "–"} />
        <Figure label="Answers you have double-marked" value={stats.data ? String(stats.data.markedByYou) : "…"} />
      </section>
      <Panel
        title="Next in the review queue"
        description="Flagged cards and student requests, oldest first."
        flush
        actions={<ButtonLink to="/app/review" size="sm" variant="secondary">Open the queue</ButtonLink>}
      >
        {queue.error ? (
          <ErrorNote message={errorText(queue.error)} className="m-4" />
        ) : (
          <DataTable
            caption="Next in the review queue"
            framed={false}
            columns={columns}
            rows={[...items].sort((a, b) => a.waitingSince.localeCompare(b.waitingSince)).slice(0, 5)}
            rowKey={(i) => i.verdictId}
            empty={
              queue.isLoading ? "Loading…" : (
                <span className="inline-flex items-center gap-2"><Inbox aria-hidden="true" className="size-4" />Nothing waiting for review.</span>
              )
            }
          />
        )}
      </Panel>
      <Panel
        title="Double-marking"
        description="Mark viva answers blind, without the grader's score, for the agreement study."
        actions={<ButtonLink to="/app/marking" size="sm" variant="secondary">Mark answers</ButtonLink>}
      >
        {stats.data ? (
          <p className="text-base text-muted">
            Answers with at least one faculty mark: <span className="font-mono text-ink tabular">{stats.data.answersMarkedOnce}</span>.
            With {stats.data.marksPerAnswer} marks: <span className="font-mono text-ink tabular">{stats.data.answersMarkedTwice}</span>.
          </p>
        ) : (
          <Loading lines={1} />
        )}
      </Panel>
    </div>
  );
}

function Figure({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-surface px-4 py-3">
      <p className="text-sm text-muted">{label}</p>
      <p className="mt-1 font-mono text-xl text-ink tabular">{value}</p>
    </div>
  );
}
