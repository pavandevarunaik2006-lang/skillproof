import type { ReactNode } from "react";
import { Badge, IntervalBar, VerdictPill, verdictLabel } from "../design";
import { CLAIM_LEVELS } from "../lib/intake";
import {
  CARD_LIMITS,
  LADDER,
  OBSERVATION_TEXT,
  REASON_TEXT,
  type CardView,
  type ObservationView,
} from "../lib/review";
import { RUBRIC } from "../lib/viva";

const levelLabel = (level: CardView["claimedLevel"]) => CLAIM_LEVELS.find((l) => l.value === level)?.label ?? level;
const date = (iso: string) => new Date(iso).toLocaleDateString();

/**
 * FR-EC-2: the EvidenceCard. Every number points at the record it came from: `linkFor` turns an
 * observation into a link (the claim page and the review page link to different places).
 * Calm on purpose: no motion, no 3D (app screens).
 */
export function EvidenceCard({ card, linkFor, children }: {
  card: CardView;
  linkFor: (observation: ObservationView) => string | undefined;
  /** Extra content under the card, such as the request-for-review form. */
  children?: ReactNode;
}) {
  const v = card.verdict;
  if (!v) {
    return (
      <p className="text-muted">
        No verdict yet. Run ClaimCheck first; the card fills in as evidence, viva answers and test results arrive.
      </p>
    );
  }
  const changed = v.systemState !== v.state;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <VerdictPill state={v.state} />
        {card.status === "UNDER_REVIEW" && <VerdictPill state="UNDER_REVIEW" />}
        <Badge>Claimed: {levelLabel(card.claimedLevel)}</Badge>
        <Badge tone="accent">Ladder {v.ladderLevel} · {LADDER[v.ladderLevel]}</Badge>
      </div>
      {changed && (
        <p className="text-sm text-muted">
          A faculty member changed the system verdict ({verdictLabel(v.systemState)}) to {verdictLabel(v.state)}.
        </p>
      )}

      <div>
        <IntervalBar point={v.pointEstimate} low={v.ciLow} high={v.ciHigh} threshold={v.threshold} />
        <p className="mt-2 text-xs text-muted">
          Estimate and 90% interval computed from the {card.observations.length} observations below. Threshold for{" "}
          {levelLabel(card.claimedLevel).toLowerCase()}: {v.threshold.toFixed(2)}. Rules {v.rulesVersion}, computed{" "}
          {date(v.computedAt)}.
        </p>
      </div>

      <div>
        <h3 className="text-sm font-bold">Why</h3>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-muted">
          {v.reasons.map((r) => (
            <li key={r}>{REASON_TEXT[r]}</li>
          ))}
        </ul>
      </div>

      <div>
        <h3 className="text-sm font-bold">Observations</h3>
        <table className="mt-2 w-full text-left text-sm">
          <caption className="sr-only">Observations used for the verdict</caption>
          <thead className="text-xs text-muted">
            <tr>
              <th scope="col" className="py-1 font-medium">What</th>
              <th scope="col" className="py-1 font-medium">Score (0–1)</th>
              <th scope="col" className="py-1 font-medium">Source</th>
            </tr>
          </thead>
          <tbody>
            {card.observations.map((o, i) => {
              const href = linkFor(o);
              return (
                <tr key={`${o.kind}-${o.sourceId}-${i}`} className="border-t border-glass-border">
                  <td className="py-1.5">{OBSERVATION_TEXT[o.kind]}</td>
                  <td className="py-1.5 font-mono tabular-nums">{o.score.toFixed(2)}</td>
                  <td className="py-1.5">
                    {href ? (
                      <a href={href} className="text-accent underline-offset-4 hover:underline">
                        {o.kind === "CODE" ? "Evidence" : o.kind === "VIVA_ANSWER" ? "Answer" : "Test run"} #{o.sourceId}
                      </a>
                    ) : (
                      <span className="text-muted">No longer available</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {card.answers.length > 0 && (
        <div>
          <h3 className="text-sm font-bold">Assessed viva</h3>
          <ul className="mt-2 space-y-1 text-sm">
            {card.answers.map((a) => (
              <li key={a.answerId} className="flex flex-wrap items-center gap-2">
                <span>Question {a.position}:</span>
                {a.score === null ? (
                  <Badge>Waiting for a faculty mark</Badge>
                ) : (
                  <span title={RUBRIC[a.score]} className="font-mono tabular-nums">{a.score} / 3</span>
                )}
                {a.scoredBy === "FACULTY" && <Badge>Marked by faculty</Badge>}
                {a.late && <Badge tone="weak">After the time limit</Badge>}
              </li>
            ))}
          </ul>
          {card.modify && (
            <p className="mt-2 text-sm text-muted">
              Modify task: {card.modify.summary ?? (card.modify.status === "UNAVAILABLE"
                ? "No task was available for this code; this does not count against you."
                : "Not attempted; this is not counted.")}
            </p>
          )}
        </div>
      )}

      {card.review && (
        <div className="rounded-md border border-glass-border p-4 text-sm">
          <p className="font-medium">
            Faculty review, {date(card.review.at)}:{" "}
            {card.review.action === "CONFIRM" ? "verdict confirmed" : `changed to ${verdictLabel(card.review.newState)}`}
          </p>
          <p className="mt-1 whitespace-pre-line text-muted">{card.review.note}</p>
        </div>
      )}

      {card.appeal && (
        <div className="rounded-md border border-glass-border p-4 text-sm">
          <p className="font-medium">
            You asked for a review on {date(card.appeal.createdAt)}.{" "}
            {card.appeal.status === "OPEN" ? "It is under review." : `Resolved on ${date(card.appeal.resolvedAt ?? card.appeal.createdAt)}.`}
          </p>
          <p className="mt-1 whitespace-pre-line text-muted">{card.appeal.reason}</p>
        </div>
      )}

      {children}

      <div>
        <h3 className="text-sm font-bold">Limits</h3>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-muted">
          {CARD_LIMITS.map((l) => (
            <li key={l}>{l}</li>
          ))}
        </ul>
      </div>
    </div>
  );
}
