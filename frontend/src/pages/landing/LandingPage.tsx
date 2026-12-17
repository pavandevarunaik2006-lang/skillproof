import { Check, Minus } from "lucide-react";
import type { ReactNode } from "react";
import { CodeSnippet } from "../../components/CodeSnippet";
import { SiteFooter } from "../../components/SiteFooter";
import { SiteHeader } from "../../components/SiteHeader";
import { ButtonLink, EvidenceLadder, IntervalBar, Tag, VerdictPill } from "../../design";
import { chapters, comparison, features, problemStats, promises } from "./content";

/**
 * The public page. It shows the product instead of decorating it: the hero is an example
 * verification record built from the same components the app uses, marked as sample data.
 * No 3D and no scroll effects; every section is plain, readable text.
 */
export default function LandingPage() {
  return (
    <>
      <SiteHeader marketing />
      <main id="main">
        <Hero />
        <HowItWorks />
        <Problem />
        <Features />
        <Different />
        <Privacy />
        <Team />
        <CallToAction />
      </main>
      <SiteFooter />
    </>
  );
}

function Section({ id, title, intro, children, tone = "plain" }: {
  id: string;
  title: string;
  intro?: string;
  children: ReactNode;
  tone?: "plain" | "raised";
}) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-title`}
      className={tone === "raised" ? "scroll-mt-14 border-y border-line bg-surface" : "scroll-mt-14"}
    >
      <div className="mx-auto max-w-6xl px-5 py-20">
        <h2 id={`${id}-title`} className="max-w-3xl font-serif text-[length:var(--sp-text-2xl)] leading-tight font-semibold md:text-[length:var(--sp-text-3xl)]">
          {title}
        </h2>
        {intro && <p className="mt-4 max-w-2xl text-md text-muted">{intro}</p>}
        <div className="mt-12">{children}</div>
      </div>
    </section>
  );
}

// ------------------------------------------------------------------ hero

const EXAMPLE_CODE = `export function useOrders(userId: string) {
  const [orders, setOrders] = useState<Order[]>([]);
  useEffect(() => {
    let live = true;
    fetchOrders(userId).then((o) => live && setOrders(o));
    return () => { live = false; };
  }, [userId]);
  return orders;
}`;

function Hero() {
  return (
    <section aria-labelledby="hero-title" className="border-b border-line">
      <div className="mx-auto grid max-w-6xl grid-cols-1 items-center gap-12 px-5 py-16 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:py-24">
        <div>
          <h1 id="hero-title" className="font-serif text-display font-semibold tracking-tight">
            Skills, proven by the code you wrote.
          </h1>
          <p className="mt-6 max-w-xl text-lg leading-relaxed text-muted">
            SkillProof checks each skill a student claims against their own code, asks them to explain and change it,
            and shows an evidence-based verdict with its uncertainty, reviewed by faculty.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <ButtonLink to="/signup" size="lg">Create a student account</ButtonLink>
            <ButtonLink to="#how" size="lg" variant="secondary">See how it works</ButtonLink>
          </div>
          <p className="mt-6 max-w-md text-sm text-muted">
            No AI-detection, no cheating labels. A language model writes questions and grades single answers; fixed,
            tested rules decide the verdict.
          </p>
        </div>
        <ExampleRecord />
      </div>
    </section>
  );
}

/** One claim followed through the chain, with sample data. */
function ExampleRecord() {
  return (
    <figure aria-labelledby="example-caption" className="min-w-0 rounded-md border border-line bg-surface shadow-overlay">
      <figcaption id="example-caption" className="flex items-center justify-between gap-3 border-b border-line px-4 py-2.5 text-sm">
        <span className="font-medium">Example EvidenceCard</span>
        <Tag>Sample data, not a real student</Tag>
      </figcaption>
      <div className="space-y-4 p-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <p className="text-md font-semibold">React, claimed at intermediate level</p>
          <EvidenceLadder level={5} size="sm" />
        </div>
        <CodeSnippet code={EXAMPLE_CODE} firstLine={4} highlight={[6, 10]} filePath="src/hooks/useOrders.ts" />
        <div className="rounded-sm border border-line px-3 py-2.5">
          <p className="text-sm text-muted">Viva question 2 of 4, answered in 2:10</p>
          <p className="mt-1 text-base font-medium">Why does the effect list userId as a dependency, and what does the cleanup do?</p>
          <p className="mt-2 text-base">
            “It refetches when the user changes, and <mark className="sp-mark">the live flag stops a slow response from an old
            user overwriting the new orders</mark>.”
          </p>
          <p className="mt-1.5 text-sm text-muted">Graded 3 of 3. The highlight is the part the grader quoted.</p>
        </div>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3 border-t border-line pt-4">
          <VerdictPill state="SUPPORTED" />
          <div className="min-w-40 flex-1">
            <IntervalBar point={0.83} low={0.66} high={0.94} threshold={0.6} tone="supported" />
          </div>
        </div>
      </div>
    </figure>
  );
}

// ------------------------------------------------------------------ sections

function HowItWorks() {
  return (
    <Section
      id="how"
      title="One verification chain: claim, evidence, explanation, verdict."
      intro="Each step adds evidence. No single step, and no language model, decides the outcome."
    >
      <ol className="grid gap-px overflow-hidden rounded-md border border-line bg-line md:grid-cols-2 lg:grid-cols-4">
        {chapters.map((c, i) => (
          <li key={c.id} className="bg-surface p-5">
            <p className="font-mono text-sm text-accent">Step {i + 1}</p>
            <h3 className="mt-1 text-lg font-semibold">{c.title}</h3>
            <p className="mt-2 text-base text-muted">{c.body}</p>
          </li>
        ))}
      </ol>
    </Section>
  );
}

function Problem() {
  return (
    <Section
      id="problem"
      tone="raised"
      title="Resumes list skills nobody checks. A repository no longer proves understanding."
      intro="Certificates show completion, not ability. A July 2026 study found that students who built with coding agents understood their own code much less (Balepur et al.)."
    >
      <dl className="grid gap-8 md:grid-cols-3">
        {problemStats.map((s) => (
          <div key={s.label} className="border-t-2 border-ink pt-4">
            <dt className="sr-only">{s.label}</dt>
            <dd className="font-serif text-[length:var(--sp-text-3xl)] font-semibold tabular">
              {s.value.toFixed("decimals" in s ? s.decimals : 0)}
              {s.suffix}
            </dd>
            <dd className="mt-2 text-base">{s.label}</dd>
            <dd className="mt-2 text-sm text-muted">Source: {s.source}</dd>
          </div>
        ))}
      </dl>
    </Section>
  );
}

function Features() {
  return (
    <Section id="features" title="Built around the student's own work.">
      <dl className="grid gap-x-12 gap-y-8 md:grid-cols-2">
        {features.map((f) => (
          <div key={f.name} className="grid grid-cols-[8.5rem_1fr] gap-4 border-t border-line pt-4">
            <dt>
              <span className="block font-semibold">{f.name}</span>
              <Tag tone={f.release === "MVP" ? "accent" : "neutral"} className="mt-1.5">{f.release}</Tag>
            </dt>
            <dd className="text-base text-muted">{f.body}</dd>
          </div>
        ))}
      </dl>
    </Section>
  );
}

function Different() {
  return (
    <Section
      id="different"
      tone="raised"
      title="Each piece exists somewhere. The chain does not."
      intro="Ratings come from the public descriptions reviewed in the project's research report."
    >
      <div className="overflow-x-auto rounded-md border border-line bg-surface">
        <table className="w-full min-w-[40rem] border-collapse text-left text-base">
          <caption className="sr-only">Capabilities of existing approaches compared with SkillProof</caption>
          <thead>
            <tr className="border-b border-line">
              <th scope="col" className="px-4 py-3 text-sm font-medium text-muted">Capability</th>
              {comparison.columns.map((c) => (
                <th
                  key={c}
                  scope="col"
                  className={c === "SkillProof" ? "bg-accent-soft px-4 py-3 text-sm font-semibold text-accent" : "px-4 py-3 text-sm font-medium text-muted"}
                >
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {comparison.rows.map((row) => (
              <tr key={row.capability} className="border-b border-line last:border-0">
                <th scope="row" className="px-4 py-3 font-normal">{row.capability}</th>
                {row.values.map((v, i) => (
                  <td key={i} className={i === row.values.length - 1 ? "bg-accent-soft px-4 py-3" : "px-4 py-3"}>
                    <Rating value={v} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Section>
  );
}

function Rating({ value }: { value: string }) {
  if (value === "Yes") {
    return (
      <span className="inline-flex items-center gap-1.5 font-medium text-supported">
        <Check aria-hidden="true" className="size-4" strokeWidth={2.5} />Yes
      </span>
    );
  }
  if (value === "No") {
    return (
      <span className="inline-flex items-center gap-1.5 text-muted">
        <Minus aria-hidden="true" className="size-4" />No
      </span>
    );
  }
  return <span className="text-ink">{value}</span>;
}

function Privacy() {
  return (
    <Section id="privacy" title="Designed for the DPDP Act 2023 and Rules 2025 from day one.">
      <ul className="grid gap-x-12 gap-y-6 md:grid-cols-2 lg:grid-cols-3">
        {promises.map((p) => (
          <li key={p.title} className="flex gap-3">
            <Check aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-supported" strokeWidth={2.5} />
            <div>
              <h3 className="font-semibold">{p.title}</h3>
              <p className="mt-1 text-base text-muted">{p.body}</p>
            </div>
          </li>
        ))}
      </ul>
    </Section>
  );
}

function Team() {
  return (
    <Section id="team" tone="raised" title="A four-person team, Department of CSE, Srinivas Institute of Technology.">
      <dl className="grid max-w-2xl gap-6 sm:grid-cols-2">
        <div className="border-t border-line pt-3">
          <dt className="text-sm text-muted">Project guide</dt>
          <dd className="mt-1 text-md font-semibold">Prof. Shreya Shetty</dd>
        </div>
        <div className="border-t border-line pt-3">
          <dt className="text-sm text-muted">Team</dt>
          {/* TODO(team): replace with the four team members' names. */}
          <dd className="mt-1 text-md text-muted">Four BE CSE students; names to be added.</dd>
        </div>
      </dl>
    </Section>
  );
}

function CallToAction() {
  return (
    <section aria-labelledby="cta-title" className="mx-auto max-w-6xl px-5 py-20">
      <div className="flex flex-wrap items-end justify-between gap-6 border-t-2 border-ink pt-8">
        <div>
          <h2 id="cta-title" className="font-serif text-[length:var(--sp-text-2xl)] font-semibold">Show what you can actually do.</h2>
          <p className="mt-2 max-w-xl text-md text-muted">
            Claim a skill, connect a repository, and get a verdict you can explain, backed by your own code.
          </p>
        </div>
        <ButtonLink to="/signup" size="lg">Create a student account</ButtonLink>
      </div>
    </section>
  );
}
