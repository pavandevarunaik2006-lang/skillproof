import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { AppLayout, Section, errorText } from "../../components/AppLayout";
import { Badge, Button, DataTable, type Column } from "../../design";
import { EVIDENCE_LEVELS, useEvidence, useIntakeMutations, useJob, type EvidenceView } from "../../lib/intake";
import { useVivaMutations, useVivaSessions, type VivaMode, type VivaSummary } from "../../lib/viva";
import { FormError } from "../auth/AuthLayout";
import { evidenceSummary } from "./ClaimsPage";

/** FR-CC-1..4: run ClaimCheck and show each piece of evidence with a link to the exact lines. */
export default function ClaimDetailPage() {
  const claimId = Number(useParams().id);
  const evidence = useEvidence(claimId);
  const claim = evidence.data?.claim;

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

function location(item: EvidenceView) {
  if (item.lineStart === null) return item.filePath;
  const lines = item.lineEnd && item.lineEnd !== item.lineStart ? `${item.lineStart}–${item.lineEnd}` : `${item.lineStart}`;
  return `${item.filePath}:${lines}`;
}

function EvidenceTable({ items, analysed }: { items: EvidenceView[]; analysed: boolean }) {
  const columns: Column<EvidenceView>[] = [
    {
      key: "level",
      header: "Level",
      render: (e) => <Badge tone={e.level >= 2 ? "accent" : "neutral"}>{e.level} · {EVIDENCE_LEVELS[e.level]}</Badge>,
    },
    { key: "source", header: "Source", render: (e) => e.source },
    {
      key: "where",
      header: "Where",
      render: (e) =>
        e.url ? (
          <a href={e.url} target="_blank" rel="noreferrer" className="font-mono text-xs break-all text-accent underline-offset-4 hover:underline">
            {location(e)}
          </a>
        ) : (
          <span className="font-mono text-xs break-all">{location(e)}</span>
        ),
    },
    { key: "rule", header: "Rule", render: (e) => <span className="font-mono text-xs">{e.ruleId}</span> },
    {
      key: "authorship",
      header: "Your share of the file",
      render: (e) =>
        e.authoredShare === null ? (
          "–"
        ) : (
          <span className="flex flex-col gap-1">
            {Math.round(e.authoredShare * 100)}%
            {e.belowAuthorshipThreshold && <span className="text-xs text-muted">Mostly written by others; not used for viva questions</span>}
          </span>
        ),
    },
  ];

  return (
    <DataTable
      caption="Evidence"
      columns={columns}
      rows={items}
      rowKey={(e) => e.id}
      empty={analysed ? "No evidence found yet in the selected sources. Add a repository or document, then run ClaimCheck again." : "Run ClaimCheck to look for evidence."}
    />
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
