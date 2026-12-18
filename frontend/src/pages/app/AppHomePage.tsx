import { ArrowUpRight, Check, Circle, Inbox } from "lucide-react";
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
import { suggestionsFor } from "../../lib/grow";
import { SuggestionRow } from "../../components/SuggestionRow";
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

  const states = claimList.map((c) => stateOf.get(c.id) ?? "NOT_ASSESSED");
  const count = (state: NodeState) => states.filter((s) => s === state).length;
  const supported = count("SUPPORTED");
  const published = badges.data?.length ?? 0;
  const nextSteps = graph.data ? suggestionsFor(claimList, stateOf, graph.data, badges.data ?? []) : [];

  return (
    <div className="space-y-6">
      {!setupDone && <SetupChecklist steps={steps} />}

      <section aria-label="At a glance" className="grid gap-px overflow-hidden rounded-md border border-line bg-line grid-cols-2 xl:grid-cols-4">
        <Metric label="Claimed skills" value={claims.isLoading ? "–" : String(claimList.length)}
          hint={`${claimList.filter((c) => c.analyzedAt).length} checked by ClaimCheck`} to="/app/claims" />
        <Metric label="Supported" value={graph.isLoading ? "–" : String(supported)} tone="supported"
          hint={claimList.length ? `of ${claimList.length} claims` : "No claims yet"} to="/app/claims" />
        <Metric label="Evidence sources" value={repos.isLoading || docs.isLoading ? "–" : String(sources)}
          hint={`${readyRepos} ${readyRepos === 1 ? "repository" : "repositories"} read, ${docs.data?.length ?? 0} documents`} to="/app/evidence" />
        <Metric label="Badges published" value={badges.isLoading ? "–" : String(published)}
          hint={pending.length ? `${pending.length} re-check ${pending.length === 1 ? "request" : "requests"} waiting` : "No requests waiting"} to="/app/badges" />
      </section>

      {claimList.length > 0 && !graph.isLoading && (
        <VerdictBreakdown
          parts={[
            { key: "SUPPORTED", label: "Supported", value: supported },
            { key: "WEAK", label: "Weak evidence", value: count("WEAK") },
            { key: "INSUFFICIENT", label: "Insufficient evidence", value: count("INSUFFICIENT") },
            { key: "NOT_ASSESSED", label: "Not assessed yet", value: count("NOT_ASSESSED") },
          ]}
        />
      )}

      {nextSteps.length > 0 && (
        <Panel
          flush
          title="Suggested next steps"
          description="From what your evidence shows today."
          actions={<Link to="/app/improve" className="sp-link text-sm">All {nextSteps.length}</Link>}
        >
          <ol className="divide-y divide-line">
            {nextSteps.slice(0, 3).map((s) => (
              <SuggestionRow key={s.key} suggestion={s} compact />
            ))}
          </ol>
        </Panel>
      )}

      <ClaimsOverview
        claims={claimList}
        loading={claims.isLoading}
        error={claims.error}
        stateOf={stateOf}
        canClaim={consent}
      />

      <div className="grid gap-6 md:grid-cols-2">
        <Panel title="Evidence sources" actions={<Link to="/app/evidence" className="sp-link text-sm">Manage</Link>}>
          {repos.isLoading || docs.isLoading ? (
            <Loading lines={2} />
          ) : sources === 0 ? (
            <p className="text-base text-muted">Nothing added yet. <Link to="/app/evidence" className="sp-link">Add a repository or a certificate</Link> so ClaimCheck has something to read.</p>
          ) : (
            <ul className="space-y-2 text-base">
              {(repos.data ?? []).map((r) => (
                <li key={r.id} className="flex items-center justify-between gap-3">
                  <span className="truncate font-mono text-sm">{r.fullName}</span>
                  <span className="shrink-0 text-sm text-muted">{r.status === "READY" ? `${r.filesAnalysed} files` : r.status.toLowerCase()}</span>
                </li>
              ))}
              {(docs.data ?? []).map((d) => (
                <li key={`doc-${d.id}`} className="flex items-center justify-between gap-3">
                  <span className="truncate font-mono text-sm">{d.filename}</span>
                  <span className="shrink-0 text-sm text-muted">{d.kind === "CERTIFICATE" ? "certificate" : "report"}</span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
        <Panel title="Re-check requests" actions={<Link to="/app/badges" className="sp-link text-sm">Badges</Link>}>
          {pending.length === 0 ? (
            <p className="text-base text-muted">No one is waiting on you. Requests from people who open your badge links appear here.</p>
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

const BREAKDOWN_COLOUR: Record<string, string> = {
  SUPPORTED: "bg-supported",
  WEAK: "bg-weak",
  INSUFFICIENT: "bg-insufficient",
  NOT_ASSESSED: "bg-line-strong",
};

/** How the claims split by what their EvidenceCards show. Drawn only from real claims. */
function VerdictBreakdown({ parts }: { parts: { key: string; label: string; value: number }[] }) {
  const total = parts.reduce((n, p) => n + p.value, 0);
  const summary = parts.filter((p) => p.value).map((p) => `${p.value} ${p.label.toLowerCase()}`).join(", ");
  return (
    <section aria-labelledby="breakdown-title" className="rounded-md border border-line bg-surface px-4 py-3.5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="breakdown-title" className="text-md font-semibold">Where your claims stand</h2>
        <p className="text-sm text-muted">Insufficient evidence means not enough to judge, never that a claim is untrue.</p>
      </div>
      <div role="img" aria-label={`${total} claims: ${summary}`} className="mt-3 flex h-2.5 gap-0.5 overflow-hidden rounded-full">
        {parts.filter((p) => p.value).map((p) => (
          <div key={p.key} className={cx("h-full first:rounded-l-full last:rounded-r-full", BREAKDOWN_COLOUR[p.key])} style={{ flexGrow: p.value }} />
        ))}
      </div>
      <ul aria-hidden="true" className="mt-2.5 flex flex-wrap gap-x-5 gap-y-1 text-sm">
        {parts.map((p) => (
          <li key={p.key} className="flex items-center gap-1.5 text-muted">
            <span className={cx("size-2 rounded-full", BREAKDOWN_COLOUR[p.key])} />
            {p.label} <span className="font-mono text-ink tabular">{p.value}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Metric({ label, value, hint, to, tone }: { label: string; value: string; hint: string; to: string; tone?: "supported" }) {
  return (
    <Link to={to} className="group bg-surface px-4 py-3.5 transition-colors duration-(--sp-dur-fast) hover:bg-surface-2 focus-visible:relative">
      <p className="flex items-center justify-between text-sm text-muted">
        {label}
        <ArrowUpRight aria-hidden="true" className="size-3.5 opacity-0 transition-opacity group-hover:opacity-100" />
      </p>
      <p className={cx("mt-1 font-mono text-2xl font-medium tabular", tone === "supported" ? "text-supported" : "text-ink")}>{value}</p>
      <p className="mt-0.5 truncate text-sm text-muted">{hint}</p>
    </Link>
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
