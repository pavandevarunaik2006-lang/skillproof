import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { AppLayout, Section, errorText } from "../../components/AppLayout";
import { EvidenceCard } from "../../components/EvidenceCard";
import { EvidenceTable } from "../../components/EvidenceTable";
import { Badge, Button } from "../../design";
import { useEvidence, useIntakeMutations, useJob } from "../../lib/intake";
import { useAppeal, useCard, type CardView, type ObservationView } from "../../lib/review";
import { useScrollToHash } from "../../lib/useScrollToHash";
import { useVivaMutations, useVivaSessions, type VivaMode, type VivaSummary } from "../../lib/viva";
import { FormError } from "../auth/AuthLayout";
import { evidenceSummary } from "./ClaimsPage";

/** FR-CC-1..4: run ClaimCheck and show each piece of evidence with a link to the exact lines. */
export default function ClaimDetailPage() {
  const claimId = Number(useParams().id);
  const evidence = useEvidence(claimId);
  const claim = evidence.data?.claim;
  useScrollToHash(Boolean(evidence.data));

  return (
    <AppLayout
      studentOnly
      title={claim ? claim.skillName : "Claim"}
      intro={<Link to="/app/claims" className="text-accent underline-offset-4 hover:underline">← All claims</Link>}
    >
      {evidence.error && <FormError message={errorText(evidence.error)} />}
      {evidence.isLoading && <p className="text-muted">Loading…</p>}
      {evidence.data && claim && (
        <>
          <CardSection claimId={claimId} />
          <Section
            title="ClaimCheck"
            description={<>Looks for evidence of “{claim.rawText}” in your selected repositories and documents. {evidenceSummary(claim)}</>}
            actions={<RunClaimCheck claimId={claimId} />}
          >
            {evidence.data.explanation && (
              <div className="space-y-2">
                <p className="max-w-3xl whitespace-pre-line text-text">{evidence.data.explanation}</p>
                {evidence.data.explanationFallback && (
                  <p className="text-xs text-muted">This summary was written from a fixed template.</p>
                )}
              </div>
            )}
          </Section>
          <EvidenceTable items={evidence.data.items} analysed={Boolean(claim.analyzedAt)} />
          <VivaSection claimId={claimId} />
        </>
      )}
    </AppLayout>
  );
}

/** FR-EC-2 / FR-EC-4: the EvidenceCard, with links to each source and the request for review. */
function CardSection({ claimId }: { claimId: number }) {
  const card = useCard(claimId);
  return (
    <Section
      title="EvidenceCard"
      description="What the evidence shows for this claim so far, and why. Every number links to where it came from."
    >
      {card.error && <FormError message={errorText(card.error)} />}
      {card.isLoading && <p className="text-muted">Loading…</p>}
      {card.data && (
        <EvidenceCard card={card.data} linkFor={(o) => studentLink(card.data, o)}>
          {card.data.canAppeal && card.data.verdict && <AppealForm claimId={claimId} verdictId={card.data.verdict.id} />}
        </EvidenceCard>
      )}
    </Section>
  );
}

/** Where a student can see an observation's source: their evidence row, viva answer or test run. */
export function studentLink(card: CardView, o: ObservationView): string | undefined {
  if (o.sourceId === null) return undefined;
  if (o.kind === "CODE") return `#evidence-${o.sourceId}`;
  if (card.sessionId === null) return undefined;
  if (o.kind === "MODIFY_TASK") return `/app/viva/${card.sessionId}#modify-result`;
  const answer = card.answers.find((a) => a.answerId === o.sourceId);
  return answer ? `/app/viva/${card.sessionId}#answer-${answer.position}` : undefined;
}

const MIN_APPEAL = 20;

function AppealForm({ claimId, verdictId }: { claimId: number; verdictId: number }) {
  const appeal = useAppeal(claimId);
  const [reason, setReason] = useState("");
  const tooShort = reason.trim().length < MIN_APPEAL;
  return (
    <form
      className="space-y-2 rounded-md border border-glass-border p-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (!tooShort) appeal.mutate({ verdictId, reason: reason.trim() });
      }}
    >
      <label htmlFor="appeal-reason" className="block text-sm font-bold">Request a review by faculty</label>
      <p id="appeal-help" className="text-xs text-muted">
        Say what you think the evidence missed (at least {MIN_APPEAL} characters). A faculty member will look at the
        card and reply with a note.
      </p>
      <textarea
        id="appeal-reason"
        aria-describedby="appeal-help"
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        maxLength={2000}
        rows={3}
        className="w-full rounded-md border border-glass-border bg-bg p-2 text-sm"
      />
      <FormError message={appeal.error ? errorText(appeal.error) : null} />
      <Button size="sm" type="submit" disabled={tooShort || appeal.isPending}>
        {appeal.isPending ? "Sending…" : "Request review"}
      </Button>
    </form>
  );
}

function RunClaimCheck({ claimId }: { claimId: number }) {
  const { analyse } = useIntakeMutations();
  const [jobId, setJobId] = useState<number | null>(null);
  const job = useJob(jobId);
  const client = useQueryClient();
  const status = job.data?.status;
  const running = analyse.isPending || (jobId !== null && status !== "DONE" && status !== "FAILED");

  useEffect(() => {
    if (status === "DONE") {
      void client.invalidateQueries({ queryKey: ["evidence", claimId] });
      void client.invalidateQueries({ queryKey: ["claims"] });
      void client.invalidateQueries({ queryKey: ["card", claimId] });
    }
  }, [status, claimId, client]);

  return (
    <div className="flex flex-col items-end gap-2">
      <Button size="sm" onClick={() => analyse.mutate(claimId, { onSuccess: (r) => setJobId(r.jobId) })} disabled={running}>
        {running ? "Checking…" : "Run ClaimCheck"}
      </Button>
      <span role="status" className="text-xs text-muted">
        {running ? "Reading your evidence. This can take a minute." : ""}
      </span>
      {(analyse.error || status === "FAILED") && (
        <FormError message={analyse.error ? errorText(analyse.error) : (job.data?.error ?? "ClaimCheck could not finish. Try again.")} />
      )}
    </div>
  );
}

const VIVA_STATUS: Record<VivaSummary["status"], string> = {
  PREPARING: "Preparing",
  READY: "In progress",
  FINISHED: "Finished",
  FAILED: "Could not be prepared",
};

/** FR-CV-1, FR-CV-5: one assessed viva per claim; practice vivas never affect the verdict. */
function VivaSection({ claimId }: { claimId: number }) {
  const sessions = useVivaSessions(claimId);
  const { start } = useVivaMutations();
  const navigate = useNavigate();
  const list = sessions.data ?? [];
  const assessed = list.find((s) => s.mode === "ASSESSED" && s.status !== "FAILED");

  const begin = (mode: VivaMode) =>
    start.mutate({ claimId, mode }, { onSuccess: (r) => navigate(`/app/viva/${r.sessionId}`) });

  return (
    <Section
      title="CodeViva"
      description="Explain and change your own code. About 3 to 5 questions, 3 minutes each, then one small change checked by tests."
      actions={
        <div className="flex flex-wrap gap-2">
          {!assessed && (
            <Button size="sm" onClick={() => begin("ASSESSED")} disabled={start.isPending}>
              Start assessed viva
            </Button>
          )}
          {assessed && assessed.status !== "FINISHED" && (
            <Button size="sm" onClick={() => navigate(`/app/viva/${assessed.id}`)}>
              Continue assessed viva
            </Button>
          )}
          <Button size="sm" variant="secondary" onClick={() => begin("PRACTICE")} disabled={start.isPending}>
            Practice viva
          </Button>
        </div>
      }
    >
      <FormError message={start.error ? errorText(start.error) : null} />
      {list.length > 0 && (
        <ul className="mt-2 space-y-2 text-sm">
          {list.map((s) => (
            <li key={s.id} className="flex flex-wrap items-center gap-3">
              <Link to={`/app/viva/${s.id}`} className="text-accent underline-offset-4 hover:underline">
                {s.mode === "PRACTICE" ? "Practice" : "Assessed"} viva, {new Date(s.startedAt).toLocaleDateString()}
              </Link>
              <Badge>{VIVA_STATUS[s.status]}</Badge>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}
