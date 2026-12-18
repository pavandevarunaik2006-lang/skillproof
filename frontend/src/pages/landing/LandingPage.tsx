import { Check, Minus, PlayCircle } from "lucide-react";
import { motion } from "motion/react";
import type { ReactNode } from "react";
import { CodeSnippet } from "../../components/CodeSnippet";
import { SiteFooter } from "../../components/SiteFooter";
import { SiteHeader } from "../../components/SiteHeader";
import { ButtonLink, EvidenceLadder, IntervalBar, Tag, VerdictPill } from "../../design";
import { ease } from "../../design/motion";
import { chapters, comparison, features, problemStats, promises } from "./content";
import { CountUp, HeroBackdrop, PointerTilt, Reveal, RisingWords, Wipe } from "./motion";

/**
 * The public page. It shows the product instead of decorating it: the hero is an example
 * verification record built from the same components the app uses, marked as sample data.
 * The landing page is the one place with motion (D59): an orchestrated hero and one reveal per
 * section, all of it reduced to plain fades or nothing when the OS asks for less motion.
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
        <Reveal>
          <h2 id={`${id}-title`} className="max-w-3xl font-serif text-[length:var(--sp-text-2xl)] leading-tight font-semibold md:text-[length:var(--sp-text-3xl)]">
            {title}
          </h2>
          {intro && <p className="mt-4 max-w-2xl text-md text-muted">{intro}</p>}
        </Reveal>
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
    <section aria-labelledby="hero-title" className="relative isolate overflow-hidden border-b border-line">
      <HeroBackdrop />
      <div className="relative mx-auto grid max-w-6xl grid-cols-1 items-center gap-12 px-5 py-16 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:py-24">
        <div>
          <h1 id="hero-title" className="font-serif text-display font-semibold tracking-tight">
            <RisingWords text="Skills, proven by the code you wrote." />
          </h1>
          <FadeUp delay={0.45}>
            <p className="mt-6 max-w-xl text-lg leading-relaxed text-muted">
              SkillProof checks each skill a student claims against their own code, asks them to explain and change it,
              and shows an evidence-based verdict with its uncertainty, reviewed by faculty.
            </p>
          </FadeUp>
          <FadeUp delay={0.6}>
            <div className="mt-8 flex flex-wrap gap-3">
              <ButtonLink to="/signup" size="lg">Create a student account</ButtonLink>
              <ButtonLink to="/demo" size="lg" variant="secondary">
                <PlayCircle aria-hidden="true" className="size-4" />Watch the demo
              </ButtonLink>
            </div>
          </FadeUp>
          <FadeUp delay={0.75}>
            <p className="mt-6 max-w-md text-sm text-muted">
              No AI-detection, no cheating labels. A language model writes questions and grades single answers; fixed,
              tested rules decide the verdict.
            </p>
          </FadeUp>
        </div>
        <motion.div
          className="min-w-0"
          initial={{ opacity: 0, y: 32, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.9, ease: ease.out, delay: 0.25 }}
        >
          <PointerTilt>
            <ExampleRecord />
          </PointerTilt>
        </motion.div>
      </div>
    </section>
  );
}

function FadeUp({ children, delay }: { children: ReactNode; delay: number }) {
  return (
    <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, ease: ease.out, delay }}>
      {children}
    </motion.div>
  );
}

/** Parts of the example record arrive in the order the product produces them. */
function Arrive({ children, delay }: { children: ReactNode; delay: number }) {
  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.55, ease: ease.out, delay }}>
      {children}
    </motion.div>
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
        <Arrive delay={0.6}>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="text-md font-semibold">React, claimed at intermediate level</p>
            <EvidenceLadder level={5} size="sm" />
          </div>
        </Arrive>
        <Arrive delay={0.8}>
          <CodeSnippet code={EXAMPLE_CODE} firstLine={4} highlight={[6, 10]} filePath="src/hooks/useOrders.ts" />
        </Arrive>
        <Arrive delay={1.05}>
        <div className="rounded-sm border border-line px-3 py-2.5">
          <p className="text-sm text-muted">Viva question 2 of 4, answered in 2:10</p>
          <p className="mt-1 text-base font-medium">Why does the effect list userId as a dependency, and what does the cleanup do?</p>
          <p className="mt-2 text-base">
            “It refetches when the user changes, and <mark className="sp-mark sp-mark-draw">the live flag stops a slow response from an old
            user overwriting the new orders</mark>.”
          </p>
          <p className="mt-1.5 text-sm text-muted">Graded 3 of 3. The highlight is the part the grader quoted.</p>
        </div>
        </Arrive>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3 border-t border-line pt-4">
          <motion.div
            initial={{ opacity: 0, scale: 0.85 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ type: "spring", stiffness: 260, damping: 18, delay: 2.3 }}
          >
            <VerdictPill state="SUPPORTED" />
          </motion.div>
          <Wipe delay={1.6} className="min-w-40 flex-1">
            <IntervalBar point={0.83} low={0.66} high={0.94} threshold={0.6} tone="supported" />
          </Wipe>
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
      <div className="relative">
        <motion.div
          aria-hidden="true"
          className="absolute -top-3 left-0 hidden h-0.5 w-full origin-left bg-accent lg:block"
          initial={{ scaleX: 0 }}
          whileInView={{ scaleX: 1 }}
          viewport={{ once: true, margin: "0px 0px -15% 0px" }}
          transition={{ duration: 1.6, ease: ease.inOut }}
        />
        <ol className="grid gap-px overflow-hidden rounded-md border border-line bg-line md:grid-cols-2 lg:grid-cols-4">
          {chapters.map((c, i) => (
            <motion.li
              key={c.id}
              className="group bg-surface p-5 transition-colors duration-(--sp-dur-base) hover:bg-accent-soft"
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "0px 0px -15% 0px" }}
              transition={{ duration: 0.6, ease: ease.out, delay: 0.15 + i * 0.35 }}
            >
              <p className="font-mono text-sm text-accent">Step {i + 1}</p>
              <h3 className="mt-1 text-lg font-semibold">{c.title}</h3>
              <p className="mt-2 text-base text-muted">{c.body}</p>
            </motion.li>
          ))}
        </ol>
      </div>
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
        {problemStats.map((s, i) => (
          <Reveal key={s.label} delay={i * 0.12} className="border-t-2 border-ink pt-4">
            <dt className="sr-only">{s.label}</dt>
            <dd className="font-serif text-[length:var(--sp-text-3xl)] font-semibold tabular">
              <CountUp value={s.value} decimals={"decimals" in s ? s.decimals : 0} />
              {s.suffix}
            </dd>
            <dd className="mt-2 text-base">{s.label}</dd>
            <dd className="mt-2 text-sm text-muted">Source: {s.source}</dd>
          </Reveal>
        ))}
      </dl>
    </Section>
  );
}

function Features() {
  return (
    <Section id="features" title="Built around the student's own work.">
      <dl className="grid gap-x-12 gap-y-8 md:grid-cols-2">
        {features.map((f, i) => (
          <Reveal key={f.name} delay={(i % 2) * 0.1 + Math.floor(i / 2) * 0.08} className="grid grid-cols-[8.5rem_1fr] gap-4 border-t border-line pt-4">
            <dt>
              <span className="block font-semibold">{f.name}</span>
              <Tag tone={f.release === "MVP" ? "accent" : "neutral"} className="mt-1.5">{f.release}</Tag>
            </dt>
            <dd className="text-base text-muted">{f.body}</dd>
          </Reveal>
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
      <Reveal className="overflow-x-auto rounded-md border border-line bg-surface">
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
            {comparison.rows.map((row, r) => (
              <tr key={row.capability} className="border-b border-line last:border-0">
                <th scope="row" className="px-4 py-3 font-normal">{row.capability}</th>
                {row.values.map((v, i) => (
                  <td key={i} className={i === row.values.length - 1 ? "bg-accent-soft px-4 py-3" : "px-4 py-3"}>
                    {i === row.values.length - 1 ? (
                      <motion.span
                        className="inline-block"
                        initial={{ opacity: 0, scale: 0.6 }}
                        whileInView={{ opacity: 1, scale: 1 }}
                        viewport={{ once: true }}
                        transition={{ type: "spring", stiffness: 300, damping: 16, delay: 0.3 + r * 0.12 }}
                      >
                        <Rating value={v} />
                      </motion.span>
                    ) : (
                      <Rating value={v} />
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </Reveal>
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
        {promises.map((p, i) => (
          <motion.li
            key={p.title}
            className="flex gap-3"
            initial={{ opacity: 0, y: 14 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: "0px 0px -10% 0px" }}
            transition={{ duration: 0.5, ease: ease.out, delay: (i % 3) * 0.1 + Math.floor(i / 3) * 0.15 }}
          >
            <Check aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-supported" strokeWidth={2.5} />
            <div>
              <h3 className="font-semibold">{p.title}</h3>
              <p className="mt-1 text-base text-muted">{p.body}</p>
            </div>
          </motion.li>
        ))}
      </ul>
    </Section>
  );
}

function CallToAction() {
  return (
    <section aria-labelledby="cta-title" className="mx-auto max-w-6xl px-5 py-20">
      <Reveal className="flex flex-wrap items-end justify-between gap-6 border-t-2 border-ink pt-8">
        <div>
          <h2 id="cta-title" className="font-serif text-[length:var(--sp-text-2xl)] font-semibold">Show what you can actually do.</h2>
          <p className="mt-2 max-w-xl text-md text-muted">
            Claim a skill, connect a repository, and get a verdict you can explain, backed by your own code.
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <ButtonLink to="/demo" size="lg" variant="secondary">Watch the demo</ButtonLink>
          <ButtonLink to="/signup" size="lg">Create a student account</ButtonLink>
        </div>
      </Reveal>
    </section>
  );
}
