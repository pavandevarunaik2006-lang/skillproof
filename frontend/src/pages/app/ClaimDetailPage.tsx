import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { AppLayout, errorText } from "../../components/AppLayout";
import { EvidenceCard } from "../../components/EvidenceCard";
import { EvidenceTable } from "../../components/EvidenceTable";
import { Button, ErrorNote, Label, Loading, Panel, Tag, Textarea } from "../../design";
import { CLAIM_LEVELS, useEvidence, useIntakeMutations, useJob, type ClaimLevel } from "../../lib/intake";
import { useAppeal, useCard, type CardView, type ObservationView } from "../../lib/review";
import { useScrollToHash } from "../../lib/useScrollToHash";
import { useVivaMutations, useVivaSessions, type VivaMode, type VivaSummary } from "../../lib/viva";
import { FormError } from "../auth/AuthLayout";
import { evidenceSummary } from "./ClaimsPage";

const levelLabel = (level: ClaimLevel) => CLAIM_LEVELS.find((l) => l.value === level)?.label ?? level;

/** FR-CC-1..4: run ClaimCheck and show each piece of evidence with a link to the exact lines. */
export default function ClaimDetailPage() {
  const claimId = Number(useParams().id);
  const evidence = useEvidence(claimId);
  const claim = evidence.data?.claim;
  useScrollToHash(Boolean(evidence.data));

  return (
    <AppLayout
      studentOnly
      width="wide"
      title={claim ? claim.skillName : "Claim"}
      crumbs={[{ label: "Claims", to: "/app/claims" }, { label: claim ? claim.skillName : "Claim" }]}
      intro={claim && <>You claimed {levelLabel(claim.level).toLowerCase()} level, written as “{claim.rawText}”.</>}
    >
      {evidence.error && <FormError message={errorText(evidence.error)} />}
      {evidence.isLoading && <Loading />}
      {evidence.data && claim && (
        <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 xl:grid-cols-[minmax(0,1fr)_20rem]">
          <div className="min-w-0 space-y-6">
            <CardSection claimId={claimId} />
            <Panel
              title="Evidence"
              description={<>Found in your selected repositories and documents. {evidenceSummary(claim)}</>}
              flush
            >
              {evidence.data.explanation && (
                <div className="space-y-1 border-b border-line px-4 py-3">
                  <p className="max-w-3xl whitespace-pre-line">{evidence.data.explanation}</p>
                  {evidence.data.explanationFallback && (
                    <p className="text-xs text-muted">This summary was written from a fixed template.</p>
                  )}
                </div>
              )}
              <EvidenceTable items={evidence.data.items} analysed={Boolean(claim.analyzedAt)} />
            </Panel>
          </div>
          <div className="space-y-6 xl:sticky xl:top-[calc(var(--sp-topbar)+1.5rem)]">
            <Panel
              title="ClaimCheck"
              description={claim.analyzedAt ? `Last checked ${new Date(claim.analyzedAt).toLocaleString()}.` : "Not run yet."}
            >
              <p className="mb-3 text-sm text-muted">
                Reads your selected sources again and records every place the skill is used.
              </p>
              <RunClaimCheck claimId={claimId} />
            </Panel>
            <VivaSection claimId={claimId} />
          </div>
        </div>
      )}
    </AppLayout>
  );
}

/** FR-EC-2 / FR-EC-4: the EvidenceCard, with links to each source and the request for review. */
function CardSection({ claimId }: { claimId: number }) {
  const card = useCard(claimId);
  return (
    <Panel
      title="EvidenceCard"
      description="What the evidence shows for this claim so far, and why. Every number links to where it came from."
    >
      {card.error && <FormError message={errorText(card.error)} />}
      {card.isLoading && <Loading />}
      {card.data && (
        <EvidenceCard card={card.data} linkFor={(o) => studentLink(card.data, o)}>
          {card.data.canAppeal && card.data.verdict && <AppealForm claimId={claimId} verdictId={card.data.verdict.id} />}
        </EvidenceCard>
      )}
    </Panel>
  );
}

/** Where a student can see an observation's source: their evidence row, viva answer or test run. */
export function studentLink(card: CardView, o: ObservationView): string | undefined {
  if (o.sourceId == null) return undefined;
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
      className="space-y-3 rounded-sm border border-line p-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (!tooShort) appeal.mutate({ verdictId, reason: reason.trim() });
      }}
    >
      <Label
        htmlFor="appeal-reason"
        hintId="appeal-help"
        hint={<>Say what you think the evidence missed (at least {MIN_APPEAL} characters). A faculty member will look at the card and reply with a note.</>}
      >
        Request a review by faculty
      </Label>
      <Textarea
        id="appeal-reason"
        aria-describedby="appeal-help"
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        maxLength={2000}
        rows={3}
      />
      <FormError message={appeal.error ? errorText(appeal.error) : null} />
      <Button size="sm" type="submit" variant="secondary" disabled={tooShort || appeal.isPending}>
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
    <div className="space-y-2">
      <Button className="w-full" onClick={() => analyse.mutate(claimId, { onSuccess: (r) => setJobId(r.jobId) })} disabled={running}>
        {running ? "Checking…" : "Run ClaimCheck"}
      </Button>
      <span role="status" className="block text-sm text-muted">
        {running ? "Reading your evidence. This can take a minute." : ""}
      </span>
      {(analyse.error || status === "FAILED") && (
        <ErrorNote message={analyse.error ? errorText(analyse.error) : (job.data?.error ?? "ClaimCheck could not finish. Try again.")} />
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
    <Panel
      title="CodeViva"
      description="Explain and change your own code: about 3 to 5 questions, 3 minutes each, then one small change checked by tests."
    >
      <div className="space-y-2">
        {!assessed && (
          <Button className="w-full" onClick={() => begin("ASSESSED")} disabled={start.isPending}>
            Start assessed viva
          </Button>
        )}
        {assessed && assessed.status !== "FINISHED" && (
          <Button className="w-full" onClick={() => navigate(`/app/viva/${assessed.id}`)}>
            Continue assessed viva
          </Button>
        )}
        <Button className="w-full" variant="secondary" onClick={() => begin("PRACTICE")} disabled={start.isPending}>
          Practice viva
        </Button>
        <p className="text-xs text-muted">Practice vivas never change your verdict.</p>
      </div>
      <FormError message={start.error ? errorText(start.error) : null} />
      {list.length > 0 && (
        <ul className="mt-4 divide-y divide-line border-t border-line text-base">
          {list.map((s) => (
            <li key={s.id} className="flex items-center justify-between gap-3 py-2">
              <Link to={`/app/viva/${s.id}`} className="sp-link">
                {s.mode === "PRACTICE" ? "Practice" : "Assessed"} viva, {new Date(s.startedAt).toLocaleDateString()}
              </Link>
              <Tag tone={s.status === "FINISHED" ? "neutral" : s.status === "FAILED" ? "weak" : "accent"}>{VIVA_STATUS[s.status]}</Tag>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
