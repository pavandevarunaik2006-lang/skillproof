import { useState } from "react";
import { Link } from "react-router";
import { AppLayout, Section, errorText } from "../../components/AppLayout";
import { Badge, Card } from "../../design";
import { CLAIM_LEVELS } from "../../lib/intake";
import { GAP_TEXT, useGap, useRoles, type GapItemView } from "../../lib/m4";

const LANGUAGE_NAME: Record<string, string> = { python: "Python", node: "JavaScript (Node)", java: "Java" };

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
      title="TaskBridge"
      intro="Pick a role to see which of its skills your evidence already supports and what to practise next. Practice never changes your EvidenceCards."
    >
      {roles.error && <p className="text-danger">{errorText(roles.error)}</p>}
      {roles.data && (
        <fieldset>
          <legend className="text-sm font-medium">Role</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {roles.data.map((role) => (
              <label
                key={role.code}
                className="flex cursor-pointer items-center gap-2 rounded-md border border-glass-border px-3 py-2 text-sm has-[:checked]:border-cyan"
              >
                <input type="radio" name="role" value={role.code} checked={selected === role.code} onChange={() => setRoleCode(role.code)} />
                {role.name}
              </label>
            ))}
          </div>
        </fieldset>
      )}

      {gap.isLoading && <p className="text-muted">Loading…</p>}
      {gap.error && <p className="text-danger">{errorText(gap.error)}</p>}
      {gap.data && (
        <Section
          title={`${gap.data.roleName}: ${gap.data.met} of ${gap.data.total} skills met`}
          description={`Practice for this role is in ${LANGUAGE_NAME[gap.data.language] ?? gap.data.language}. Skills are listed in the order they build on each other.`}
        >
          <ol className="space-y-3">
            {gap.data.items.map((line) => (
              <GapLine key={line.item.skillId} line={line} />
            ))}
          </ol>
        </Section>
      )}
    </AppLayout>
  );
}

function GapLine({ line }: { line: GapItemView }) {
  const { item, challengeLanguage, readyChallenges } = line;
  const met = item.status === "MET";
  const level = CLAIM_LEVELS.find((l) => l.value === item.minLevel)?.label ?? item.minLevel;
  return (
    <li>
      <Card className="flex flex-wrap items-start justify-between gap-3 p-4">
        <div className="min-w-0">
          <p className="font-medium">
            {item.claimId ? <Link to={`/app/claims/${item.claimId}`} className="underline">{item.name}</Link> : item.name}
            <span className="ml-2 text-sm text-muted">needs {level}</span>
          </p>
          <p className="mt-1 text-sm">
            <Badge tone={met ? "supported" : "neutral"}>{GAP_TEXT[item.status]}</Badge>
          </p>
          {!met && item.waitsFor.length > 0 && (
            <p className="mt-1 text-sm text-faint">Comes after: {item.waitsFor.join(", ")}</p>
          )}
        </div>
        {!met && challengeLanguage && (
          <Link
            to={`/app/taskbridge/skills/${item.code}?language=${challengeLanguage}`}
            className="text-sm font-medium text-accent underline-offset-4 hover:underline"
          >
            Practise{readyChallenges > 0 ? ` (${readyChallenges} ready)` : ""}
          </Link>
        )}
        {!met && !challengeLanguage && <span className="text-sm text-faint">No practice task for this skill yet</span>}
      </Card>
    </li>
  );
}
