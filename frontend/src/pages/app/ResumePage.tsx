import { FileText, Upload } from "lucide-react";
import { useRef, useState, type FormEvent } from "react";
import { Link } from "react-router";
import { AppLayout, errorText } from "../../components/AppLayout";
import { claimStates } from "../../components/ClaimsTable";
import { Button, ErrorNote, Notice, Panel, Select, Tag, VerdictPill, cx, useToast } from "../../design";
import { compareResume, useAnalyseResume, type ResumeAnalysis, type ResumeSkill } from "../../lib/grow";
import { CLAIM_LEVELS, useClaims, useIntakeMutations, type ClaimLevel } from "../../lib/intake";
import { useSkillGraph } from "../../lib/m4";
import { documentProblem } from "./EvidencePage";

/** D63: compare a resume with the evidence. The file is read once on the server and not kept. */
export default function ResumePage() {
  const analyse = useAnalyseResume();
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [sent, setSent] = useState(0);

  const choose = (picked: File | undefined) => {
    analyse.reset();
    if (!picked) return;
    const issue = documentProblem(picked);
    setProblem(issue);
    setFile(issue ? null : picked);
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!file) return setProblem("Choose your resume as a PDF first.");
    setSent(0);
    analyse.mutate({ file, onProgress: setSent });
  };

  return (
    <AppLayout
      studentOnly
      title="Resume check"
      intro="See which skills on your resume your evidence backs, which still need evidence, and what your evidence shows that your resume leaves out."
    >
      <Panel title="Your resume" description="PDF with selectable text, up to 5 pages. It is read once to find skill names; SkillProof does not store it or send it to the AI service.">
        <form onSubmit={onSubmit} className="grid gap-3 md:grid-cols-[1fr_auto] md:items-center">
          <label
            htmlFor="resume-file"
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              choose(e.dataTransfer.files[0]);
            }}
            className={cx(
              "flex min-h-14 cursor-pointer items-center gap-3 rounded-sm border border-dashed px-4 py-3 text-base transition-colors duration-(--sp-dur-fast)",
              "focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-accent",
              dragging ? "border-accent bg-accent-soft" : problem ? "border-danger" : "border-line-strong hover:bg-surface-2",
            )}
          >
            <FileText aria-hidden="true" className="size-5 shrink-0 text-muted" />
            {file ? (
              <span className="min-w-0 truncate">
                <span className="font-mono text-ink">{file.name}</span>
                <span className="ml-2 text-sm text-muted">{(file.size / 1024).toFixed(0)} KB</span>
              </span>
            ) : (
              <span className="text-muted">Drop your resume here, or <span className="font-medium text-accent">choose a PDF</span></span>
            )}
            <input
              id="resume-file"
              ref={input}
              type="file"
              accept="application/pdf,.pdf"
              className="sr-only"
              aria-label="Resume PDF"
              aria-describedby={problem ? "resume-problem" : undefined}
              onChange={(e) => choose(e.target.files?.[0])}
            />
          </label>
          <Button type="submit" icon={<Upload aria-hidden="true" />} disabled={!file || analyse.isPending}>
            {!analyse.isPending ? "Check resume" : sent < 1 ? `Uploading ${Math.round(sent * 100)}%` : "Reading…"}
          </Button>
          {problem && <p id="resume-problem" role="alert" className="text-sm text-danger md:col-span-2">{problem}</p>}
        </form>
        {analyse.error && <ErrorNote className="mt-3" message={errorText(analyse.error)} />}
      </Panel>

      {analyse.data && <ResumeResult analysis={analyse.data} />}
    </AppLayout>
  );
}

function ResumeResult({ analysis }: { analysis: ResumeAnalysis }) {
  const claims = useClaims();
  const graph = useSkillGraph();
  const stateOf = claimStates(graph.data?.nodes);
  const result = compareResume(analysis.skills, claims.data ?? [], stateOf);
  const listOnly = analysis.skills.filter((s) => !s.inContext);
  const tips = [
    !analysis.githubLinked && "Add a link to your GitHub profile, so readers can see the code behind your skills.",
    listOnly.length > 0 &&
      `${names(listOnly.map((s) => s.name))} ${listOnly.length === 1 ? "appears" : "appear"} only in a skills list. Name ${listOnly.length === 1 ? "it" : "them"} in a project line that says what you built.`,
    analysis.quantifiedLines === 0 && "No measured results found. Where you can, say what changed: users served, time saved, tests added.",
    analysis.pages > 2 && `The resume is ${analysis.pages} pages. Most student resumes fit on one or two.`,
  ].filter(Boolean) as string[];

  return (
    <div aria-live="polite" className="space-y-6">
      <section aria-label="Summary" className="grid grid-cols-2 gap-px overflow-hidden rounded-md border border-line bg-line xl:grid-cols-4">
        <Figure label="Skills named" value={analysis.skills.length} hint="from the SkillProof catalogue" />
        <Figure label="Backed by evidence" value={result.backed.length} hint="EvidenceCard shows Supported" tone="supported" />
        <Figure label="Need evidence" value={result.needsEvidence.length + result.notClaimed.length} hint="claimed or not yet claimed" />
        <Figure label="Length" value={analysis.pages} hint={`${analysis.pages === 1 ? "page" : "pages"}, ${analysis.words} words`} />
      </section>

      {analysis.skills.length === 0 && (
        <Notice tone="weak">No skills from the catalogue were found. If your resume is a scanned image, export it again as a PDF with selectable text.</Notice>
      )}

      {result.backed.length > 0 && (
        <Panel flush title="Backed by your evidence" description="These are on your resume, and your EvidenceCard supports them.">
          <ul className="divide-y divide-line">
            {result.backed.map(({ skill, claim }) => (
              <SkillRow key={skill.code} skill={skill} right={<VerdictPill state="SUPPORTED" />} to={`/app/claims/${claim.id}`} />
            ))}
          </ul>
        </Panel>
      )}

      {result.needsEvidence.length > 0 && (
        <Panel flush title="On your resume, evidence not there yet" description="You claimed these. Insufficient evidence means not enough to judge, never that the skill is missing.">
          <ul className="divide-y divide-line">
            {result.needsEvidence.map(({ skill, claim, state }) => (
              <SkillRow
                key={skill.code}
                skill={skill}
                to={`/app/claims/${claim.id}`}
                right={state && state !== "NOT_ASSESSED" ? <VerdictPill state={state} /> : <Tag>Not assessed yet</Tag>}
              />
            ))}
          </ul>
        </Panel>
      )}

      {result.notClaimed.length > 0 && (
        <Panel flush title="On your resume, not claimed yet" description="Claim them so ClaimCheck can look for them in your code.">
          <ul className="divide-y divide-line">
            {result.notClaimed.map((skill) => (
              <SkillRow key={skill.code} skill={skill} right={<ClaimInline skill={skill} />} />
            ))}
          </ul>
        </Panel>
      )}

      {result.missing.length > 0 && (
        <Panel title="Supported, but missing from your resume" description="Your evidence supports these, and your resume does not name them.">
          <ul className="flex flex-wrap gap-2">
            {result.missing.map((c) => (
              <li key={c.id}>
                <Link to={`/app/claims/${c.id}`} className="inline-flex h-8 items-center rounded-sm border border-line px-3 text-base hover:bg-surface-2">
                  {c.skillName}
                </Link>
              </li>
            ))}
          </ul>
        </Panel>
      )}

      {tips.length > 0 && (
        <Panel title="Ways to make the resume clearer">
          <ul className="list-disc space-y-1.5 pl-5 text-base text-muted marker:text-faint">
            {tips.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
        </Panel>
      )}
    </div>
  );
}

function SkillRow({ skill, right, to }: { skill: ResumeSkill; right: React.ReactNode; to?: string }) {
  return (
    <li className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:gap-4">
      <div className="min-w-0 flex-1">
        <p className="font-medium">
          {to ? <Link to={to} className="hover:text-accent hover:underline">{skill.name}</Link> : skill.name}
          <span className="ml-2 text-sm font-normal text-muted">
            {skill.mentions} {skill.mentions === 1 ? "mention" : "mentions"}
            {!skill.inContext && ", skills list only"}
          </span>
        </p>
        <p className="mt-0.5 truncate font-mono text-sm text-muted" title={skill.excerpt}>“{skill.excerpt}”</p>
      </div>
      <div className="shrink-0">{right}</div>
    </li>
  );
}

function ClaimInline({ skill }: { skill: ResumeSkill }) {
  const { createClaim } = useIntakeMutations();
  const [level, setLevel] = useState<ClaimLevel>("BEGINNER");
  const toast = useToast();
  return (
    <div className="flex items-center gap-2">
      <label htmlFor={`level-${skill.code}`} className="sr-only">Level for {skill.name}</label>
      <Select id={`level-${skill.code}`} value={level} onChange={(e) => setLevel(e.target.value as ClaimLevel)} className="h-8 w-36">
        {CLAIM_LEVELS.map((l) => (
          <option key={l.value} value={l.value}>{l.label}</option>
        ))}
      </Select>
      <Button
        size="sm"
        variant="secondary"
        disabled={createClaim.isPending || createClaim.isSuccess}
        onClick={() =>
          createClaim.mutate(
            { skillCode: skill.code, level, rawText: skill.name },
            {
              onSuccess: () => toast(`Claimed ${skill.name}. Run ClaimCheck on it from Claims.`, "success"),
              onError: (err) => toast(errorText(err), "error"),
            },
          )
        }
      >
        {createClaim.isSuccess ? "Claimed" : `Claim ${skill.name}`}
      </Button>
    </div>
  );
}

function Figure({ label, value, hint, tone }: { label: string; value: number; hint: string; tone?: "supported" }) {
  return (
    <div className="bg-surface px-4 py-3.5">
      <p className="text-sm text-muted">{label}</p>
      <p className={cx("mt-1 font-mono text-2xl font-medium tabular", tone === "supported" ? "text-supported" : "text-ink")}>{value}</p>
      <p className="mt-0.5 truncate text-sm text-muted">{hint}</p>
    </div>
  );
}

function names(list: string[]): string {
  if (list.length <= 1) return list.join("");
  return `${list.slice(0, -1).join(", ")} and ${list[list.length - 1]}`;
}
