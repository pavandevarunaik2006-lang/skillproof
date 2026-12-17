import { useState } from "react";
import { Link } from "react-router";
import { AppLayout, errorText } from "../../components/AppLayout";
import { ChoiceRow, ErrorNote, Loading, Panel, Tag, cx, type Tone } from "../../design";
import { CLAIM_LEVELS } from "../../lib/intake";
import { GAP_TEXT, useGap, useRoles, type GapItemView, type GapStatus } from "../../lib/m4";

const LANGUAGE_NAME: Record<string, string> = { python: "Python", node: "JavaScript (Node)", java: "Java" };

const GAP_TONE: Record<GapStatus, Tone> = {
  MET: "supported",
  BELOW_LEVEL: "weak",
  WEAK: "weak",
  NO_EVIDENCE: "insufficient",
  NOT_ASSESSED: "accent",
  NOT_CLAIMED: "neutral",
};

/**
 * FR-TB-1: what a role needs, compared with what your evidence shows, in the order the skill
 * graph suggests learning it. Gaps are described by evidence, never as failures.
 */
export default function TaskBridgePage() {
  const roles = useRoles();
  const [roleCode, setRoleCode] = useState<string | null>(null);
  const selected = roleCode ?? roles.data?.[0]?.code ?? null;
  const gap = useGap(selected);

  return (
    <AppLayout
      studentOnly
      width="wide"
      title="TaskBridge"
      intro="Pick a role to see which of its skills your evidence already supports and what to practise next. Practice never changes your EvidenceCards."
    >
      {roles.error && <ErrorNote message={errorText(roles.error)} />}
      <div className="grid items-start gap-6 lg:grid-cols-[16rem_minmax(0,1fr)]">
        {roles.data && (
          <Panel title="Role">
            <fieldset>
              <legend className="sr-only">Role</legend>
              <div className="space-y-1.5">
                {roles.data.map((role) => (
                  <ChoiceRow
                    key={role.code}
                    type="radio"
                    name="role"
                    value={role.code}
                    checked={selected === role.code}
                    onChange={() => setRoleCode(role.code)}
                    description={`${role.skillCount} skills`}
                  >
                    {role.name}
                  </ChoiceRow>
                ))}
              </div>
            </fieldset>
          </Panel>
        )}

        <div className="min-w-0">
          {gap.isLoading && <Loading />}
          {gap.error && <ErrorNote message={errorText(gap.error)} />}
          {gap.data && (
            <Panel
              title={`${gap.data.roleName}: ${gap.data.met} of ${gap.data.total} skills met`}
              description={`Practice for this role is in ${LANGUAGE_NAME[gap.data.language] ?? gap.data.language}. Skills are listed in the order they build on each other.`}
            >
              <Progress met={gap.data.met} total={gap.data.total} />
              <ol className="mt-5">
                {gap.data.items.map((line, i) => (
                  <GapLine
                    key={line.item.skillId}
                    line={line}
                    step={i + 1}
                    last={i === gap.data.items.length - 1}
                    nameOf={(code) => gap.data.items.find((l) => l.item.code === code)?.item.name ?? code}
                  />
                ))}
              </ol>
            </Panel>
          )}
        </div>
      </div>
    </AppLayout>
  );
}

function Progress({ met, total }: { met: number; total: number }) {
  return (
    <div aria-hidden="true" className="flex gap-0.5">
      {Array.from({ length: total }, (_, i) => (
        <span key={i} className={cx("h-1.5 flex-1 rounded-[1px]", i < met ? "bg-supported" : "bg-line-strong/60")} />
      ))}
    </div>
  );
}

/** One step of the learning path: a marker on a line, the skill, its state and what to do. */
function GapLine({ line, step, last, nameOf }: { line: GapItemView; step: number; last: boolean; nameOf: (code: string) => string }) {
  const { item, challengeLanguage, readyChallenges } = line;
  const met = item.status === "MET";
  const level = CLAIM_LEVELS.find((l) => l.value === item.minLevel)?.label ?? item.minLevel;
  return (
    <li className="grid grid-cols-[1.5rem_1fr] gap-x-3">
      <div className="flex flex-col items-center">
        <span
          aria-hidden="true"
          className={cx(
            "grid size-6 shrink-0 place-items-center rounded-full border font-mono text-xs",
            met ? "border-supported bg-supported-soft text-supported" : "border-line-strong bg-surface text-muted",
          )}
        >
          {step}
        </span>
        {!last && <span aria-hidden="true" className="w-px flex-1 bg-line" />}
      </div>
      <div className={cx("flex flex-wrap items-start justify-between gap-3", last ? "pb-0" : "pb-5")}>
        <div className="min-w-0">
          <p className="font-medium">
            {item.claimId ? <Link to={`/app/claims/${item.claimId}`} className="sp-link">{item.name}</Link> : item.name}
            <span className="ml-2 text-sm font-normal text-muted">needs {level}</span>
          </p>
          <p className="mt-1">
            <Tag tone={GAP_TONE[item.status]}>{GAP_TEXT[item.status]}</Tag>
          </p>
          {!met && item.waitsFor.length > 0 && (
            <p className="mt-1 text-sm text-muted">Comes after: {item.waitsFor.map(nameOf).join(", ")}</p>
          )}
        </div>
        {!met && challengeLanguage && (
          <Link
            to={`/app/taskbridge/skills/${item.code}?language=${challengeLanguage}`}
            className="inline-flex h-8 items-center rounded-sm border border-line-strong px-3 text-sm font-medium hover:bg-surface-2"
          >
            Practise{readyChallenges > 0 ? ` (${readyChallenges} ready)` : ""}
          </Link>
        )}
        {!met && !challengeLanguage && <span className="text-sm text-muted">No practice task for this skill yet</span>}
      </div>
    </li>
  );
}
