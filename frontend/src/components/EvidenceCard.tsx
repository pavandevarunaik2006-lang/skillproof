import { Info } from "lucide-react";
import type { ReactNode } from "react";
import { EmptyState, EvidenceLadder, IntervalBar, Notice, Tag, VerdictPill, verdictLabel } from "../design";
import { CLAIM_LEVELS } from "../lib/intake";
import { CARD_LIMITS, OBSERVATION_TEXT, REASON_TEXT, type CardView, type ObservationView } from "../lib/review";
import { RUBRIC } from "../lib/viva";

const levelLabel = (level: CardView["claimedLevel"]) => CLAIM_LEVELS.find((l) => l.value === level)?.label ?? level;
const date = (iso: string) => new Date(iso).toLocaleDateString();
const TONE = { SUPPORTED: "supported", WEAK: "weak", INSUFFICIENT: "insufficient" } as const;

/**
 * FR-EC-2: the EvidenceCard, laid out as a record. The verdict and how sure it is come first; every
 * number below points at the record it came from (`linkFor`: the claim page and the review page
 * link to different places). Calm on purpose: no motion, no 3D.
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
      <EmptyState title="No verdict yet">
        Run ClaimCheck first. The card fills in as evidence, viva answers and test results arrive.
      </EmptyState>
    );
  }
  const changed = v.systemState !== v.state;

  return (
    <div className="divide-y divide-line">
      {/* Verdict and confidence */}
      <div className="grid gap-6 pb-5 md:grid-cols-[minmax(0,15rem)_1fr]">
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <VerdictPill state={v.state} />
            {card.status === "UNDER_REVIEW" && <VerdictPill state="UNDER_REVIEW" />}
          </div>
          <dl className="space-y-2 text-base">
            <div>
              <dt className="text-sm text-muted">Claimed level</dt>
              <dd className="font-medium">{levelLabel(card.claimedLevel)}</dd>
            </div>
            <div>
              <dt className="text-sm text-muted">Highest evidence</dt>
              <dd><EvidenceLadder level={v.ladderLevel} /></dd>
            </div>
          </dl>
        </div>
        <div>
          <p className="text-sm font-medium">How sure</p>
          <IntervalBar
            className="mt-1"
            point={v.pointEstimate}
            low={v.ciLow}
            high={v.ciHigh}
            threshold={v.threshold}
            tone={TONE[v.state]}
          />
          <dl className="mt-3 grid grid-cols-3 gap-3 text-sm">
            <div>
              <dt className="text-muted">Estimate</dt>
              <dd className="font-mono text-ink tabular">{v.pointEstimate.toFixed(2)}</dd>
            </div>
            <div>
              <dt className="text-muted">90% interval</dt>
              <dd className="font-mono text-ink tabular">{v.ciLow.toFixed(2)}–{v.ciHigh.toFixed(2)}</dd>
            </div>
            <div>
              <dt className="text-muted">Threshold</dt>
              <dd className="font-mono text-ink tabular">{v.threshold.toFixed(2)}</dd>
            </div>
          </dl>
          <p className="mt-2 text-xs text-muted">
            From {card.observations.length} observations. Threshold for {levelLabel(card.claimedLevel).toLowerCase()}.
            Rules {v.rulesVersion}, computed {date(v.computedAt)}.
          </p>
        </div>
      </div>

      {changed && (
        <div className="py-4">
          <Notice tone="accent" icon={<Info />}>
            A faculty member changed the system verdict ({verdictLabel(v.systemState)}) to {verdictLabel(v.state)}.
          </Notice>
        </div>
      )}

      {/* Why */}
      <div className="py-5">
        <h3 className="text-base font-semibold">Why</h3>
        <ul className="mt-2 space-y-1.5 text-base">
          {v.reasons.map((r) => (
            <li key={r} className="flex gap-2">
              <span aria-hidden="true" className="mt-2 size-1 shrink-0 rounded-full bg-faint" />
              <span>{REASON_TEXT[r]}</span>
            </li>
          ))}
        </ul>
      </div>

      {/* Observations */}
      <div className="py-5">
        <h3 className="text-base font-semibold">Observations</h3>
        <table className="mt-2 w-full text-left text-base">
          <caption className="sr-only">Observations used for the verdict</caption>
          <thead>
            <tr className="text-sm text-muted">
              <th scope="col" className="py-1.5 font-medium">What</th>
              <th scope="col" className="w-40 py-1.5 font-medium">Score (0–1)</th>
              <th scope="col" className="py-1.5 text-right font-medium">Source</th>
            </tr>
          </thead>
          <tbody>
            {card.observations.length === 0 && (
              <tr className="border-t border-line">
                <td colSpan={3} className="py-3 text-muted">No observations yet. ClaimCheck and an assessed viva add them.</td>
              </tr>
            )}
            {card.observations.map((o, i) => {
              const href = linkFor(o);
              return (
                <tr key={`${o.kind}-${o.sourceId}-${i}`} className="border-t border-line">
                  <td className="py-2">{OBSERVATION_TEXT[o.kind]}</td>
                  <td className="py-2">
                    <span className="flex items-center gap-2">
                      <span aria-hidden="true" className="h-1.5 w-16 overflow-hidden rounded-full bg-surface-2">
                        <span className="block h-full bg-ink/60" style={{ width: `${Math.round(o.score * 100)}%` }} />
                      </span>
                      <span className="font-mono text-sm tabular">{o.score.toFixed(2)}</span>
                    </span>
                  </td>
                  <td className="py-2 text-right">
                    {href ? (
                      <a href={href} className="sp-link font-mono text-sm">
                        {o.kind === "CODE" ? "Evidence" : o.kind === "VIVA_ANSWER" ? "Answer" : "Test run"} #{o.sourceId}
                      </a>
                    ) : (
                      <span className="text-sm text-muted">
                        {o.sourceId == null && o.kind === "CODE" ? "No code found yet" : "No longer available"}
                      </span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {card.answers.length > 0 && (
        <div className="py-5">
          <h3 className="text-base font-semibold">Assessed viva</h3>
          <ul className="mt-2 space-y-1.5 text-base">
            {card.answers.map((a) => (
              <li key={a.answerId} className="flex flex-wrap items-center gap-2">
                <span className="w-24 text-muted">Question {a.position}</span>
                {a.score === null ? (
                  <Tag>Waiting for a faculty mark</Tag>
                ) : (
                  <span className="font-mono tabular" title={RUBRIC[a.score]}>
                    {a.score} / 3 <span className="font-sans text-sm text-muted">· {RUBRIC[a.score]}</span>
                  </span>
                )}
                {a.scoredBy === "FACULTY" && <Tag>Marked by faculty</Tag>}
                {a.late && <Tag tone="weak">After the time limit</Tag>}
              </li>
            ))}
          </ul>
          {card.modify && (
            <p className="mt-3 text-base">
              <span className="text-muted">Modify task: </span>
              {card.modify.summary ?? (card.modify.status === "UNAVAILABLE"
                ? "No task was available for this code; this does not count against you."
                : "Not attempted; this is not counted.")}
            </p>
          )}
        </div>
      )}

      {(card.review || card.appeal || children) && (
        <div className="space-y-3 py-5">
          {card.review && (
            <div className="rounded-sm border border-line bg-surface-2 p-3 text-base">
              <p className="font-medium">
                Faculty review, {date(card.review.at)}:{" "}
                {card.review.action === "CONFIRM" ? "verdict confirmed" : `changed to ${verdictLabel(card.review.newState)}`}
              </p>
              <p className="mt-1 whitespace-pre-line text-muted">{card.review.note}</p>
            </div>
          )}
          {card.appeal && (
            <div className="rounded-sm border border-line bg-surface-2 p-3 text-base">
              <p className="font-medium">
                You asked for a review on {date(card.appeal.createdAt)}.{" "}
                {card.appeal.status === "OPEN" ? "It is under review." : `Resolved on ${date(card.appeal.resolvedAt ?? card.appeal.createdAt)}.`}
              </p>
              <p className="mt-1 whitespace-pre-line text-muted">{card.appeal.reason}</p>
            </div>
          )}
          {children}
        </div>
      )}

      <div className="pt-5">
        <h3 className="text-sm font-semibold">Limits of this card</h3>
        <ul className="mt-1.5 space-y-1 text-sm text-muted">
          {CARD_LIMITS.map((l) => (
            <li key={l}>{l}</li>
          ))}
        </ul>
      </div>
    </div>
  );
}
