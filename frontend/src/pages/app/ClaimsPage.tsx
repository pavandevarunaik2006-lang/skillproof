import { useState, type FormEvent } from "react";
import { Link } from "react-router";
import { AppLayout, Section, errorText } from "../../components/AppLayout";
import { Badge, Button, DataTable, useToast, type Column } from "../../design";
import {
  CLAIM_LEVELS,
  EVIDENCE_LEVELS,
  useClaims,
  useIntakeMutations,
  type ClaimLevel,
  type ClaimView,
  type Normalisation,
} from "../../lib/intake";
import { Field, FormError } from "../auth/AuthLayout";

/** FR-CL-1..3: state a skill in your own words, confirm the catalogue match, pick a level. */
export default function ClaimsPage() {
  return (
    <AppLayout
      studentOnly
      title="Skill claims"
      intro="Claim the skills you want verified. SkillProof then looks for evidence in the repositories and documents you chose."
    >
      <NewClaim />
      <ClaimList />
    </AppLayout>
  );
}

function NewClaim() {
  const { normalise, createClaim } = useIntakeMutations();
  const toast = useToast();
  const [text, setText] = useState("");
  const [result, setResult] = useState<Normalisation | null>(null);
  const [skillCode, setSkillCode] = useState<string | null>(null);
  const [level, setLevel] = useState<ClaimLevel>("INTERMEDIATE");

  const onFind = (event: FormEvent) => {
    event.preventDefault();
    if (!text.trim()) return;
    normalise.mutate(text.trim(), {
      onSuccess: (found) => {
        setResult(found);
        // Pre-select only a confident match; otherwise the student chooses.
        setSkillCode(found.confident ? (found.candidates[0]?.code ?? null) : null);
      },
    });
  };

  const onCreate = () => {
    if (!skillCode || !result) return;
    createClaim.mutate(
      { skillCode, level, rawText: result.text },
      {
        onSuccess: (claim) => {
          toast(`Claim added: ${claim.skillName}.`, "success");
          setText("");
          setResult(null);
          setSkillCode(null);
        },
      },
    );
  };

  return (
    <Section title="Add a claim" description="Write the skill the way you would on a CV, for example “Spring Boot REST APIs”.">
      <form onSubmit={onFind} className="flex flex-wrap items-end gap-3">
        <div className="min-w-64 flex-1">
          <Field name="claim-text" label="Skill" value={text} maxLength={200} onChange={(e) => setText(e.target.value)} required />
        </div>
        <Button type="submit" variant="secondary" disabled={normalise.isPending || !text.trim()}>
          {normalise.isPending ? "Matching…" : "Find skill"}
        </Button>
      </form>
      <div className="mt-3">
        <FormError message={normalise.error || createClaim.error ? errorText(normalise.error ?? createClaim.error) : null} />
      </div>

      {result && (
        <div className="mt-5 space-y-5">
          {result.candidates.length === 0 ? (
            <p className="text-muted">No catalogue skill matches “{result.text}”. Try a more common name.</p>
          ) : (
            <fieldset>
              <legend className="text-sm font-medium">
                {result.confident ? "Best match" : "Which of these did you mean?"}
              </legend>
              <div className="mt-2 space-y-2">
                {result.candidates.map((c) => (
                  <label key={c.code} className="flex items-center gap-3 rounded-md border border-glass-border px-3 py-2 text-sm">
                    <input
                      type="radio"
                      name="skill"
                      value={c.code}
                      checked={skillCode === c.code}
                      onChange={() => setSkillCode(c.code)}
                      className="size-4 accent-(--sp-cyan)"
                    />
                    <span className="font-medium">{c.name}</span>
                    <span className="text-muted">{c.category}</span>
                  </label>
                ))}
              </div>
            </fieldset>
          )}

          {result.candidates.length > 0 && (
            <div className="flex flex-wrap items-end gap-3">
              <div>
                <label htmlFor="claim-level" className="block text-sm font-medium">Your level</label>
                <select
                  id="claim-level"
                  value={level}
                  onChange={(e) => setLevel(e.target.value as ClaimLevel)}
                  className="mt-1.5 block h-11 rounded-md border border-glass-border bg-bg px-3 text-text focus:border-cyan focus:outline-none"
                >
                  {CLAIM_LEVELS.map((l) => (
                    <option key={l.value} value={l.value}>{l.label}</option>
                  ))}
                </select>
              </div>
              <Button onClick={onCreate} disabled={!skillCode || createClaim.isPending}>
                {createClaim.isPending ? "Adding…" : "Add claim"}
              </Button>
            </div>
          )}
        </div>
      )}
    </Section>
  );
}

const levelLabel = (level: ClaimLevel) => CLAIM_LEVELS.find((l) => l.value === level)?.label ?? level;

/** Neutral wording: a claim not yet checked or with nothing found is never shown as false (principle 3). */
export function evidenceSummary(claim: Pick<ClaimView, "analyzedAt" | "evidenceCount" | "maxLevel">) {
  if (!claim.analyzedAt) return <Badge>Not checked yet</Badge>;
  if (claim.evidenceCount === 0 || claim.maxLevel === null) return <Badge tone="insufficient">No evidence found yet</Badge>;
  return (
    <Badge tone="accent">
      {claim.evidenceCount} {claim.evidenceCount === 1 ? "item" : "items"}, up to “{EVIDENCE_LEVELS[claim.maxLevel]}”
    </Badge>
  );
}

function ClaimList() {
  const claims = useClaims();
  const columns: Column<ClaimView>[] = [
    {
      key: "skill",
      header: "Skill",
      render: (c) => (
        <Link to={`/app/claims/${c.id}`} className="font-medium text-accent underline-offset-4 hover:underline">
          {c.skillName}
        </Link>
      ),
    },
    { key: "level", header: "Claimed level", render: (c) => levelLabel(c.level) },
    { key: "evidence", header: "Evidence", render: (c) => evidenceSummary(c) },
  ];

  if (claims.error) return <FormError message={errorText(claims.error)} />;
  return (
    <DataTable
      caption="Your claims"
      columns={columns}
      rows={claims.data ?? []}
      rowKey={(c) => c.id}
      empty={claims.isLoading ? "Loading…" : "No claims yet."}
    />
  );
}
