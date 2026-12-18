import { ArrowUpRight } from "lucide-react";
import { Link } from "react-router";
import { DataTable, EvidenceLadder, Tag, VerdictPill, useMediaQuery, type Column } from "../design";
import { CLAIM_LEVELS, type ClaimView } from "../lib/intake";
import type { NodeState } from "../lib/m4";

const levelLabel = (level: ClaimView["level"]) => CLAIM_LEVELS.find((l) => l.value === level)?.label ?? level;

/** The one thing to do next for a claim, from its real state. */
export function nextStep(claim: ClaimView, state: NodeState | undefined): string {
  if (!claim.analyzedAt) return "Run ClaimCheck";
  if (claim.evidenceCount === 0) return "Add evidence, then check again";
  if (claim.status === "UNDER_REVIEW") return "Wait for faculty review";
  if (!state || state === "NOT_ASSESSED") return "Take an assessed viva";
  return "Read the EvidenceCard";
}

/**
 * Claims with how far their evidence reaches and the verdict the EvidenceCard shows (state comes
 * from the skill graph, which carries one state per claimed skill). Sits inside a Panel.
 */
export function ClaimsTable({ claims, stateOf, empty }: {
  claims: ClaimView[];
  stateOf: Map<number, NodeState>;
  empty?: React.ReactNode;
}) {
  // Below the sm breakpoint a five-column table needs sideways scrolling; show one card per claim instead.
  const narrow = useMediaQuery("(max-width: 639px)");
  if (narrow) return <ClaimCards claims={claims} stateOf={stateOf} empty={empty} />;

  const columns: Column<ClaimView>[] = [
    {
      key: "skill",
      header: "Skill",
      render: (c) => (
        <Link to={`/app/claims/${c.id}`} className="font-medium text-ink hover:text-accent hover:underline">
          {c.skillName}
        </Link>
      ),
    },
    { key: "level", header: "Claimed", render: (c) => <span className="text-muted">{levelLabel(c.level)}</span> },
    {
      key: "evidence",
      header: "Evidence found",
      render: (c) => <EvidenceLadder size="sm" level={c.analyzedAt ? (c.maxLevel ?? 0) : null} />,
    },
    {
      key: "verdict",
      header: "Verdict",
      render: (c) => <ClaimVerdict claim={c} state={stateOf.get(c.id)} />,
    },
    {
      key: "next",
      header: "Next step",
      render: (c) => (
        <Link to={`/app/claims/${c.id}`} className="sp-link inline-flex items-center gap-1 text-sm whitespace-nowrap">
          {nextStep(c, stateOf.get(c.id))}
          <ArrowUpRight aria-hidden="true" className="size-3.5" />
        </Link>
      ),
    },
  ];
  return <DataTable caption="Your claims" framed={false} columns={columns} rows={claims} rowKey={(c) => c.id} empty={empty} />;
}

function ClaimVerdict({ claim, state }: { claim: ClaimView; state: NodeState | undefined }) {
  if (claim.status === "UNDER_REVIEW") return <VerdictPill state="UNDER_REVIEW" />;
  if (state && state !== "NOT_ASSESSED") return <VerdictPill state={state} />;
  return <Tag>Not assessed yet</Tag>;
}

/** The same facts as the table, one card per claim, for phones. */
function ClaimCards({ claims, stateOf, empty }: { claims: ClaimView[]; stateOf: Map<number, NodeState>; empty?: React.ReactNode }) {
  if (claims.length === 0) return <div className="px-4 py-6">{empty ?? <p className="text-muted">No claims yet.</p>}</div>;
  return (
    <ul aria-label="Your claims" className="divide-y divide-line">
      {claims.map((c) => (
        <li key={c.id}>
          <Link to={`/app/claims/${c.id}`} className="block px-4 py-3.5 active:bg-surface-2">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate font-medium text-ink">{c.skillName}</p>
                <p className="text-sm text-muted">Claimed {levelLabel(c.level).toLowerCase()}</p>
              </div>
              <ClaimVerdict claim={c} state={stateOf.get(c.id)} />
            </div>
            <div className="mt-2.5">
              <EvidenceLadder size="sm" level={c.analyzedAt ? (c.maxLevel ?? 0) : null} />
            </div>
            <p className="mt-2 inline-flex items-center gap-1 text-sm font-medium text-accent">
              {nextStep(c, stateOf.get(c.id))}
              <ArrowUpRight aria-hidden="true" className="size-3.5" />
            </p>
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** Claim id to the state its EvidenceCard shows, from the skill graph. */
export function claimStates(nodes: { claimId: number | null; state: NodeState }[] | undefined): Map<number, NodeState> {
  return new Map((nodes ?? []).filter((n) => n.claimId !== null).map((n) => [n.claimId!, n.state]));
}
