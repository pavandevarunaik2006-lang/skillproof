import { Search } from "lucide-react";
import { useState, type FormEvent } from "react";
import { AppLayout, errorText } from "../../components/AppLayout";
import { ClaimsTable, claimStates } from "../../components/ClaimsTable";
import {
  Button,
  cx,
  ChoiceRow,
  EmptyState,
  ErrorNote,
  Input,
  Label,
  Loading,
  Panel,
  Select,
  Tag,
  useToast,
} from "../../design";
import {
  CLAIM_LEVELS,
  EVIDENCE_LEVELS,
  useClaims,
  useIntakeMutations,
  type ClaimLevel,
  type ClaimView,
  type Normalisation,
} from "../../lib/intake";
import { useSkillGraph } from "../../lib/m4";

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
    <Panel title="Add a claim" description="Write the skill the way you would on a CV, for example “Spring Boot REST APIs”.">
      <form onSubmit={onFind} className="flex flex-wrap items-end gap-2">
        <div className="min-w-64 flex-1">
          <Label htmlFor="field-claim-text">Skill</Label>
          <Input
            id="field-claim-text"
            name="claim-text"
            className="mt-1"
            value={text}
            maxLength={200}
            onChange={(e) => setText(e.target.value)}
            required
          />
        </div>
        <Button type="submit" variant="secondary" icon={<Search aria-hidden="true" />} disabled={normalise.isPending || !text.trim()}>
          {normalise.isPending ? "Matching…" : "Find skill"}
        </Button>
      </form>
      <ErrorNote className="mt-3" message={normalise.error || createClaim.error ? errorText(normalise.error ?? createClaim.error) : null} />

      {result && (
        <div className="mt-5 space-y-4 border-t border-line pt-4">
          {result.candidates.length === 0 ? (
            <p className="text-muted">No catalogue skill matches “{result.text}”. Try a more common name.</p>
          ) : (
            <fieldset>
              <legend className="text-sm font-medium">
                {result.confident ? "Best match" : "Which of these did you mean?"}
              </legend>
              <div className="mt-2 grid gap-2 sm:grid-cols-2">
                {result.candidates.map((c) => (
                  <ChoiceRow
                    key={c.code}
                    type="radio"
                    name="skill"
                    value={c.code}
                    checked={skillCode === c.code}
                    onChange={() => setSkillCode(c.code)}
                    description={c.category}
                  >
                    {c.name}
                  </ChoiceRow>
                ))}
              </div>
            </fieldset>
          )}

          {result.candidates.length > 0 && (
            <div className="flex flex-wrap items-end gap-2">
              <div>
                <Label htmlFor="claim-level">Your level</Label>
                <Select id="claim-level" className="mt-1" value={level} onChange={(e) => setLevel(e.target.value as ClaimLevel)}>
                  {CLAIM_LEVELS.map((l) => (
                    <option key={l.value} value={l.value}>{l.label}</option>
                  ))}
                </Select>
              </div>
              <Button onClick={onCreate} disabled={!skillCode || createClaim.isPending}>
                {createClaim.isPending ? "Adding…" : "Add claim"}
              </Button>
            </div>
          )}
        </div>
      )}
    </Panel>
  );
}

/** Neutral wording: a claim not yet checked or with nothing found is never shown as false (principle 3). */
export function evidenceSummary(claim: Pick<ClaimView, "analyzedAt" | "evidenceCount" | "maxLevel">) {
  if (!claim.analyzedAt) return <Tag>Not checked yet</Tag>;
  if (claim.evidenceCount === 0 || claim.maxLevel === null) return <Tag tone="insufficient">No evidence found yet</Tag>;
  return (
    <Tag tone="accent">
      {claim.evidenceCount} {claim.evidenceCount === 1 ? "item" : "items"}, up to “{EVIDENCE_LEVELS[claim.maxLevel]}”
    </Tag>
  );
}

const FILTERS = [
  { key: "ALL", label: "All" },
  { key: "SUPPORTED", label: "Supported" },
  { key: "WEAK", label: "Weak evidence" },
  { key: "INSUFFICIENT", label: "Insufficient evidence" },
  { key: "NOT_ASSESSED", label: "Not assessed" },
] as const;

function ClaimList() {
  const claims = useClaims();
  const graph = useSkillGraph();
  const [filter, setFilter] = useState<(typeof FILTERS)[number]["key"]>("ALL");
  const [query, setQuery] = useState("");
  const stateOf = claimStates(graph.data?.nodes);
  const all = claims.data ?? [];
  const stateFor = (id: number) => stateOf.get(id) ?? "NOT_ASSESSED";
  const countOf = (key: string) => (key === "ALL" ? all.length : all.filter((c) => stateFor(c.id) === key).length);
  const shown = all.filter(
    (c) => (filter === "ALL" || stateFor(c.id) === filter) && c.skillName.toLowerCase().includes(query.trim().toLowerCase()),
  );

  return (
    <Panel title="Your claims" flush>
      {all.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-2.5">
          <div role="group" aria-label="Filter by verdict" className="flex flex-wrap gap-1">
            {FILTERS.map((f) => (
              <button
                key={f.key}
                type="button"
                aria-pressed={filter === f.key}
                onClick={() => setFilter(f.key)}
                className={cx(
                  "h-7 rounded-xs px-2.5 text-sm whitespace-nowrap transition-colors duration-(--sp-dur-fast)",
                  filter === f.key ? "bg-accent-soft font-medium text-ink" : "text-muted hover:bg-surface-2 hover:text-ink",
                )}
              >
                {f.label} <span className="ml-0.5 font-mono text-xs tabular">{countOf(f.key)}</span>
              </button>
            ))}
          </div>
          <label htmlFor="claim-search" className="sr-only">Search claims</label>
          <Input
            id="claim-search"
            type="search"
            placeholder="Search skills"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="ml-auto h-8 w-48"
          />
        </div>
      )}
      {claims.error ? (
        <ErrorNote className="m-4" message={errorText(claims.error)} />
      ) : claims.isLoading ? (
        <Loading className="p-4" />
      ) : (
        <ClaimsTable
          claims={shown}
          stateOf={stateOf}
          empty={
            all.length === 0 ? (
              <EmptyState title="No claims yet" className="items-center text-center">Add your first claim above.</EmptyState>
            ) : (
              <EmptyState title="No claims match" className="items-center text-center">
                Try another filter or clear the search.
              </EmptyState>
            )
          }
        />
      )}
    </Panel>
  );
}
