import { Download } from "lucide-react";
import { downloadOpenBadge } from "../lib/openBadge";
import { useState, type FormEvent, type ReactNode } from "react";
import { useParams } from "react-router";
import { Logo } from "../components/SiteHeader";
import { ThemeToggle } from "../components/ThemeToggle";
import { Badge, Button, EvidenceLadder, IntervalBar, Loading, Panel } from "../design";
import { CLAIM_LEVELS } from "../lib/intake";
import { BADGE_STATUS_TEXT, RECHECK_TEXT, usePublicBadge, useRequestRecheck } from "../lib/m4";
import { Field, FormError } from "./auth/AuthLayout";

/**
 * FR-LP-1: the public page a verifier opens from a badge link, laid out as a verification record.
 * It summarises the evidence without code, file names or the student's email (NFR-2), and lets
 * the verifier ask for a re-check (FR-LP-2), which happens only if the student accepts.
 */
export default function PublicBadgePage() {
  const slug = useParams().slug ?? "";
  const badge = usePublicBadge(slug);
  const b = badge.data;

  return (
    <div className="min-h-dvh bg-canvas">
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex h-14 max-w-5xl items-center gap-4 px-5">
          <Logo />
          <span className="hidden text-sm text-muted sm:inline">Public verification record</span>
          <div className="ml-auto"><ThemeToggle /></div>
        </div>
      </header>
      <main id="main" className="mx-auto max-w-5xl px-5 py-10">
        {badge.isLoading && <Loading label="Loading the badge…" />}
        {badge.error && (
          <Panel title="Badge not found">
            <p className="text-muted">This link is not valid, or the student has removed the badge.</p>
          </Panel>
        )}
        {b && (
          <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
            <article aria-labelledby="badge-title" className="rounded-md border border-line bg-surface">
              <header className="border-b border-line px-6 py-6 sm:px-8">
                <p className="text-sm text-muted">LiveProof badge</p>
                <h1 id="badge-title" className="mt-1 font-serif text-3xl font-semibold tracking-tight">{b.skillName}</h1>
                <p className="mt-1 text-md text-muted">
                  {b.holderName ? `${b.holderName}, ` : ""}
                  claimed at {CLAIM_LEVELS.find((l) => l.value === b.claimedLevel)?.label ?? b.claimedLevel} level
                </p>
                <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2">
                  <Badge tone={b.status === "ACTIVE" || b.status === "RE_VERIFIED" ? "supported" : "neutral"}>
                    {BADGE_STATUS_TEXT[b.status]}
                  </Badge>
                  <span className="text-sm text-muted">
                    Issued {new Date(b.issuedAt).toLocaleDateString()}
                    {b.lastVerifiedAt && `, last verified ${new Date(b.lastVerifiedAt).toLocaleDateString()}`}
                  </span>
                </div>
                {!b.stillCurrent && (
                  <p className="mt-3 text-sm text-muted">
                    The student's evidence for this skill has been updated since this badge was issued.
                  </p>
                )}
              </header>

              <section aria-labelledby="summary-title" className="px-6 py-6 sm:px-8">
                <h2 id="summary-title" className="text-md font-semibold">Evidence summary</h2>
                <dl className="mt-3 divide-y divide-line border-y border-line text-base">
                  <Row term="Evidence ladder">
                    <EvidenceLadder level={b.evidence.ladderLevel} />
                  </Row>
                  <Row term="Code evidence">
                    {b.evidence.codeItems} item{b.evidence.codeItems === 1 ? "" : "s"}, best at level {b.evidence.maxCodeLevel} of 3
                  </Row>
                  <Row term="Viva answers counted">
                    {b.evidence.vivaAnswersCounted}
                    {b.evidence.vivaMeanScore !== null && `, average ${b.evidence.vivaMeanScore} of 3`}
                  </Row>
                  <Row term="Code change under test">
                    {b.evidence.modifyTaskPassed === null ? "None" : b.evidence.modifyTaskPassed ? "Tests passed" : "Tests did not pass"}
                  </Row>
                  <Row term="Documents">{b.evidence.documents}</Row>
                  <Row term="Scoring rules">Version {b.rulesVersion}</Row>
                </dl>
                <div className="mt-6">
                  <p className="text-sm font-medium">Estimated skill, with its 90% interval</p>
                  <IntervalBar className="mt-1" point={b.evidence.estimate} low={b.evidence.ciLow} high={b.evidence.ciHigh} tone="supported" />
                  <p className="mt-1 font-mono text-sm text-muted tabular">
                    {b.evidence.estimate.toFixed(2)} (90% interval {b.evidence.ciLow.toFixed(2)}–{b.evidence.ciHigh.toFixed(2)})
                  </p>
                </div>
              </section>

              <footer className="border-t border-line bg-surface-2 px-6 py-4 text-sm text-muted sm:px-8">
                Verdicts come from fixed, published scoring rules over code evidence, timed viva answers and a code change
                checked by tests. An AI model writes questions and grades single answers; it never decides the verdict.
              </footer>
            </article>

            <div className="space-y-6">
              <Panel title="Open Badges 3.0" description="Download this badge as an OpenBadgeCredential for a wallet or another platform. It links back to this page for verification.">
                <Button variant="secondary" className="w-full" icon={<Download />} onClick={() => downloadOpenBadge(b)}>
                  Download badge JSON
                </Button>
              </Panel>
              <RecheckForm slug={slug} open={b.rechecks.some((r) => r.status === "PENDING" || r.status === "ACCEPTED")} />
              {b.rechecks.length > 0 && (
                <Panel title="Re-check history">
                  <ul className="space-y-1.5 text-base">
                    {b.rechecks.map((r, i) => (
                      <li key={i} className="flex justify-between gap-3">
                        <span className="text-muted">{new Date(r.requestedAt).toLocaleDateString()}</span>
                        <span>{r.result ? RECHECK_TEXT[r.result] : r.status === "ACCEPTED" ? "In progress" : "Waiting for the student"}</span>
                      </li>
                    ))}
                  </ul>
                </Panel>
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

function Row({ term, children }: { term: string; children: ReactNode }) {
  return (
    <div className="grid gap-1 py-2.5 sm:grid-cols-[12rem_1fr]">
      <dt className="text-muted">{term}</dt>
      <dd className="font-medium">{children}</dd>
    </div>
  );
}

function RecheckForm({ slug, open }: { slug: string; open: boolean }) {
  const request = useRequestRecheck(slug);
  const [email, setEmail] = useState("");

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (email.trim()) request.mutate(email.trim());
  };

  return (
    <Panel
      title="Ask for a re-check"
      description="The student is asked to take a short new viva on this skill. They may accept or decline; the result appears on this page."
    >
      {request.isSuccess ? (
        <p className="text-base" role="status">Request sent. Check this page later for the result.</p>
      ) : open ? (
        <p className="text-base text-muted">A re-check is already in progress for this badge.</p>
      ) : (
        <form onSubmit={onSubmit} className="space-y-3">
          <Field name="verifier-email" type="email" label="Your email" value={email} maxLength={254} onChange={(e) => setEmail(e.target.value)} required />
          <FormError message={request.error ? request.error.message : null} />
          <Button type="submit" className="w-full" disabled={request.isPending}>Request re-check</Button>
        </form>
      )}
      <p className="mt-3 text-xs text-muted">
        Your email is shown only to the student and is deleted 30 days after the request closes.
      </p>
    </Panel>
  );
}
