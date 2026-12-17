import { useState, type FormEvent } from "react";
import { useParams } from "react-router";
import { SiteHeader } from "../components/SiteHeader";
import { Badge, Button, Card, IntervalBar } from "../design";
import { CLAIM_LEVELS } from "../lib/intake";
import { BADGE_STATUS_TEXT, RECHECK_TEXT, usePublicBadge, useRequestRecheck } from "../lib/m4";
import { LADDER } from "../lib/review";
import { Field, FormError } from "./auth/AuthLayout";

/**
 * FR-LP-1: the public page a verifier opens from a badge link. It summarises the evidence
 * without code, file names or the student's email (NFR-2), and lets the verifier ask for a
 * re-check (FR-LP-2), which happens only if the student accepts.
 */
export default function PublicBadgePage() {
  const slug = useParams().slug ?? "";
  const badge = usePublicBadge(slug);
  const b = badge.data;

  return (
    <>
      <SiteHeader />
      <main id="main" className="mx-auto max-w-3xl space-y-6 px-5 py-10">
        {badge.isLoading && <p className="text-muted">Loading…</p>}
        {badge.error && (
          <Card>
            <h1 className="text-2xl font-bold">Badge not found</h1>
            <p className="mt-2 text-muted">This link is not valid, or the student has removed the badge.</p>
          </Card>
        )}
        {b && (
          <>
            <Card>
              <p className="text-sm text-muted">SkillProof LiveProof badge</p>
              <h1 className="mt-1 text-3xl font-bold">{b.skillName}</h1>
              <p className="mt-1 text-muted">
                {b.holderName ? `${b.holderName}, ` : ""}
                claimed at {CLAIM_LEVELS.find((l) => l.value === b.claimedLevel)?.label ?? b.claimedLevel} level
              </p>
              <p className="mt-4 flex flex-wrap items-center gap-2">
                <Badge tone={b.status === "ACTIVE" || b.status === "RE_VERIFIED" ? "supported" : "neutral"}>
                  {BADGE_STATUS_TEXT[b.status]}
                </Badge>
                <span className="text-sm text-muted">
                  Issued {new Date(b.issuedAt).toLocaleDateString()}
                  {b.lastVerifiedAt && `, last verified ${new Date(b.lastVerifiedAt).toLocaleDateString()}`}
                </span>
              </p>
              {!b.stillCurrent && (
                <p className="mt-3 text-sm text-muted">
                  The student's evidence for this skill has been updated since this badge was issued.
                </p>
              )}
            </Card>

            <Card>
              <h2 className="text-lg font-bold">Evidence summary</h2>
              <dl className="mt-4 grid gap-4 text-sm sm:grid-cols-2">
                <Item term="Evidence ladder">Level {b.evidence.ladderLevel}: {LADDER[b.evidence.ladderLevel]}</Item>
                <Item term="Code evidence">
                  {b.evidence.codeItems} item{b.evidence.codeItems === 1 ? "" : "s"}, best at level {b.evidence.maxCodeLevel} of 3
                </Item>
                <Item term="Viva answers counted">
                  {b.evidence.vivaAnswersCounted}
                  {b.evidence.vivaMeanScore !== null && `, average ${b.evidence.vivaMeanScore} of 3`}
                </Item>
                <Item term="Code change under test">
                  {b.evidence.modifyTaskPassed === null ? "None" : b.evidence.modifyTaskPassed ? "Tests passed" : "Tests did not pass"}
                </Item>
                <Item term="Documents">{b.evidence.documents}</Item>
                <Item term="Scoring rules">Version {b.rulesVersion}</Item>
              </dl>
              <div className="mt-5">
                <p className="text-sm font-medium">Estimated skill, with its 90% interval</p>
                <IntervalBar point={b.evidence.estimate} low={b.evidence.ciLow} high={b.evidence.ciHigh} />
              </div>
              <p className="mt-4 text-xs text-faint">
                Verdicts come from fixed, published scoring rules over code evidence, timed viva answers and a code change
                checked by tests. An AI model writes questions and grades single answers; it never decides the verdict.
              </p>
            </Card>

            <RecheckForm slug={slug} open={b.rechecks.some((r) => r.status === "PENDING" || r.status === "ACCEPTED")} />

            {b.rechecks.length > 0 && (
              <Card>
                <h2 className="text-lg font-bold">Re-check history</h2>
                <ul className="mt-3 space-y-1 text-sm">
                  {b.rechecks.map((r, i) => (
                    <li key={i}>
                      {new Date(r.requestedAt).toLocaleDateString()}:{" "}
                      {r.result ? RECHECK_TEXT[r.result] : r.status === "ACCEPTED" ? "In progress" : "Waiting for the student"}
                    </li>
                  ))}
                </ul>
              </Card>
            )}
          </>
        )}
      </main>
    </>
  );
}

function Item({ term, children }: { term: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-muted">{term}</dt>
      <dd className="mt-0.5 font-medium">{children}</dd>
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
    <Card>
      <h2 className="text-lg font-bold">Ask for a re-check</h2>
      <p className="mt-2 text-sm text-muted">
        The student is asked to take a short new viva on this skill. They may accept or decline; the result appears on this
        page. Your email is shown only to the student and is deleted 30 days after the request closes.
      </p>
      {request.isSuccess ? (
        <p className="mt-4 text-sm" role="status">Request sent. Check this page later for the result.</p>
      ) : open ? (
        <p className="mt-4 text-sm text-muted">A re-check is already in progress for this badge.</p>
      ) : (
        <form onSubmit={onSubmit} className="mt-4 space-y-3">
          <Field name="verifier-email" type="email" label="Your email" value={email} maxLength={254} onChange={(e) => setEmail(e.target.value)} required />
          <FormError message={request.error ? request.error.message : null} />
          <Button type="submit" disabled={request.isPending}>Request re-check</Button>
        </form>
      )}
    </Card>
  );
}
