import { useEffect, type ReactNode } from "react";
import { Reveal, StaggerText } from "../../components/Reveal";
import { SiteFooter } from "../../components/SiteFooter";
import { SiteHeader } from "../../components/SiteHeader";
import { TiltCard } from "../../components/TiltCard";
import { Badge, ButtonLink, GlassPanel, IntervalBar, Stat, VerdictPill } from "../../design";
import { usePrefersReducedMotion } from "../../design/useReducedMotion";
import { HeroBackdrop } from "../../three/HeroBackdrop";
import { chapters, comparison, features, problemStats, promises } from "./content";

/** Smooth scrolling on the marketing page only, and never with reduced motion. */
function useLenis() {
  const reduced = usePrefersReducedMotion();
  useEffect(() => {
    // Touch screens scroll natively (Lenis would not smooth them anyway), so phones skip
    // the library and its start-up layout work.
    if (reduced || window.matchMedia("(pointer: coarse)").matches) return;
    let stop = () => {};
    import("lenis").then(({ default: Lenis }) => {
      const lenis = new Lenis({ anchors: true });
      let frame = requestAnimationFrame(function raf(time) {
        lenis.raf(time);
        frame = requestAnimationFrame(raf);
      });
      stop = () => {
        cancelAnimationFrame(frame);
        lenis.destroy();
      };
    });
    return () => stop();
  }, [reduced]);
}

export default function LandingPage() {
  useLenis();
  return (
    <>
      <SiteHeader marketing />
      <main id="main">
        <Hero />
        <Problem />
        <HowItWorks />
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

function Section({ id, eyebrow, title, intro, children }: { id: string; eyebrow: string; title: string; intro?: string; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="mx-auto max-w-6xl scroll-mt-20 px-5 py-24">
      <Reveal>
        <p className="text-sm font-medium tracking-wide text-accent uppercase">{eyebrow}</p>
        <h2 id={`${id}-title`} className="mt-3 max-w-3xl text-3xl font-bold md:text-[length:var(--sp-text-3xl)]">
          {title}
        </h2>
        {intro && <p className="mt-4 max-w-2xl text-lg text-muted">{intro}</p>}
      </Reveal>
      <div className="mt-12">{children}</div>
    </section>
  );
}

function Hero() {
  return (
    <section aria-labelledby="hero-title" className="relative isolate flex min-h-[calc(100dvh-4rem)] items-center overflow-hidden">
      <HeroBackdrop />
      <p className="sr-only">
        Illustration: a slowly rotating constellation of glowing skill nodes joined by lines of light. Small particles,
        standing for skill claims, fly in, pass through a violet evidence ring at the centre and settle on nodes, which
        then glow as verified.
      </p>
      <div className="mx-auto w-full max-w-6xl px-5 py-24 text-center">
        <Badge tone="accent" className="mx-auto">BE CSE mini-project · SIT Mangaluru · 2026–27</Badge>
        <h1 id="hero-title" className="mx-auto mt-6 max-w-4xl text-display leading-[1.02] font-bold">
          <StaggerText text="Skills, proven by" /> <StaggerText text="the code you wrote." className="sp-text-gradient" startIndex={3} />
        </h1>
        <Reveal delay={0.35}>
          <p className="mx-auto mt-6 max-w-2xl text-lg text-muted md:text-xl">
            SkillProof checks each skill a student claims against their own code, asks them to explain and change it,
            and shows an evidence-based verdict with its uncertainty, reviewed by faculty.
          </p>
          <div className="mt-10 flex flex-wrap justify-center gap-3">
            <ButtonLink to="/signup" size="lg" magnetic className="sp-gradient-border">
              Verify your skills
            </ButtonLink>
            <ButtonLink to="#how" size="lg" variant="secondary" magnetic>
              See how it works
            </ButtonLink>
          </div>
        </Reveal>
      </div>
    </section>
  );
}

function Problem() {
  return (
    <Section
      id="problem"
      eyebrow="The problem"
      title="Resumes list skills nobody checks. A repository no longer proves understanding."
      intro="Certificates show completion, not ability. A July 2026 study found that students who built with coding agents understood their own code much less (Balepur et al.)."
    >
      <ul className="grid gap-6 md:grid-cols-3">
        {problemStats.map((s, i) => (
          <li key={s.label}>
            <Reveal delay={i * 0.08} className="h-full">
              <GlassPanel className="h-full">
                <Stat label={s.label} value={s.value} suffix={s.suffix} decimals={"decimals" in s ? s.decimals : 0} />
                <p className="mt-3 text-xs text-faint">Source: {s.source}</p>
              </GlassPanel>
            </Reveal>
          </li>
        ))}
      </ul>
    </Section>
  );
}

function HowItWorks() {
  return (
    <Section
      id="how"
      eyebrow="How it works"
      title="One verification chain: claim, evidence, explanation, verdict."
      intro="Each step adds evidence. No single step, and no language model, decides the outcome."
    >
      <ol className="grid gap-6 md:grid-cols-2">
        {chapters.map((c, i) => (
          <li key={c.id}>
            <Reveal delay={(i % 2) * 0.08} className="h-full">
              <GlassPanel className="h-full">
                <div className="flex items-baseline gap-3">
                  <span className="font-mono text-sm text-accent">{c.step}</span>
                  <h3 className="text-xl font-bold">{c.title}</h3>
                </div>
                <p className="mt-3 text-muted">{c.body}</p>
                <ChapterVisual id={c.id} />
              </GlassPanel>
            </Reveal>
          </li>
        ))}
      </ol>
    </Section>
  );
}

/** Small static previews; M4 turns these into pinned, scroll-driven 3D chapters. */
function ChapterVisual({ id }: { id: string }) {
  if (id === "claim") {
    return (
      <div className="mt-5 flex flex-wrap gap-2" aria-label="Example claims">
        <Badge tone="accent">React · Intermediate</Badge>
        <Badge tone="accent">SQL · Beginner</Badge>
        <Badge tone="accent">Spring Boot · Intermediate</Badge>
      </div>
    );
  }
  if (id === "evidence") {
    return (
      <pre className="mt-5 overflow-x-auto rounded-md border border-glass-border bg-bg p-4 font-mono text-xs leading-relaxed text-muted" aria-label="Example evidence: a custom React hook in the student's code">
        <span className="text-faint">src/hooks/useOrders.ts · lines 4–12 · level 3</span>
        {"\n"}
        <span className="text-accent">export function</span> useOrders(userId) {"{"}
        {"\n"}  const [orders, setOrders] = useState([]);
        {"\n"}  useEffect(() =&gt; load(userId), [userId]);
        {"\n"}  return orders;
        {"\n"}
        {"}"}
      </pre>
    );
  }
  if (id === "explain") {
    return (
      <p className="mt-5 rounded-md border border-glass-border bg-bg p-4 text-sm text-text">
        <span className="text-faint">Question 2 of 4 · 3:00</span>
        <br />
        Why does <code className="font-mono text-accent">useOrders</code> list <code className="font-mono text-accent">userId</code> as an
        effect dependency, and what would happen without it?
      </p>
    );
  }
  return (
    <div className="mt-5 rounded-md border border-glass-border bg-bg p-4">
      <div className="mb-3 flex items-center justify-between">
        <span className="text-sm text-muted">React · Intermediate</span>
        <VerdictPill state="SUPPORTED" />
      </div>
      <IntervalBar point={0.83} low={0.64} high={0.96} threshold={0.6} />
    </div>
  );
}

function Features() {
  return (
    <Section id="features" eyebrow="Features" title="Built around the student's own work.">
      <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {features.map((f, i) => (
          <li key={f.name}>
            <Reveal delay={(i % 3) * 0.06} className="h-full">
              <TiltCard>
                <div className="flex items-center justify-between gap-3">
                  <h3 className="text-lg font-bold">{f.name}</h3>
                  <Badge tone={f.release === "MVP" ? "accent" : "neutral"}>{f.release}</Badge>
                </div>
                <p className="mt-3 text-sm text-muted">{f.body}</p>
              </TiltCard>
            </Reveal>
          </li>
        ))}
      </ul>
    </Section>
  );
}

function Different() {
  return (
    <Section
      id="different"
      eyebrow="Why it's different"
      title="Each piece exists somewhere. The chain does not."
      intro="Ratings come from the public descriptions reviewed in the project's research report."
    >
      <Reveal>
        <div className="overflow-x-auto rounded-lg border border-glass-border bg-surface">
          <table className="w-full min-w-[40rem] border-collapse text-left text-sm">
            <caption className="sr-only">Capabilities of existing approaches compared with SkillProof</caption>
            <thead>
              <tr className="border-b border-glass-border">
                <th scope="col" className="px-4 py-3 font-medium text-muted">Capability</th>
                {comparison.columns.map((c) => (
                  <th key={c} scope="col" className={c === "SkillProof" ? "px-4 py-3 font-bold text-accent" : "px-4 py-3 font-medium text-muted"}>
                    {c}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {comparison.rows.map((row) => (
                <tr key={row.capability} className="border-b border-glass-border/60 last:border-0">
                  <th scope="row" className="px-4 py-3 font-normal text-text">{row.capability}</th>
                  {row.values.map((v, i) => (
                    <td key={i} className={i === row.values.length - 1 ? "px-4 py-3 font-medium text-supported" : "px-4 py-3 text-muted"}>
                      {v}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Reveal>
    </Section>
  );
}

function Privacy() {
  return (
    <Section id="privacy" eyebrow="Privacy and fairness" title="Designed for the DPDP Act 2023 and Rules 2025 from day one.">
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {promises.map((p, i) => (
          <li key={p.title}>
            <Reveal delay={(i % 3) * 0.06} className="h-full">
              <div className="h-full rounded-lg border border-glass-border bg-surface p-5">
                <h3 className="font-bold">{p.title}</h3>
                <p className="mt-2 text-sm text-muted">{p.body}</p>
              </div>
            </Reveal>
          </li>
        ))}
      </ul>
    </Section>
  );
}

function Team() {
  return (
    <Section id="team" eyebrow="Team and guide" title="A four-person team, Department of CSE, Srinivas Institute of Technology.">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <GlassPanel className="lg:col-span-1">
          <p className="text-xs tracking-wide text-accent uppercase">Guide</p>
          <p className="mt-2 font-display text-lg font-bold">Prof. Shreya Shetty</p>
        </GlassPanel>
        {/* TODO(team): replace with the four team members' names. */}
        {[1, 2, 3, 4].map((n) => (
          <GlassPanel key={n}>
            <p className="text-xs tracking-wide text-faint uppercase">Team member</p>
            <p className="mt-2 font-display text-lg font-bold text-muted">Name to be added</p>
          </GlassPanel>
        ))}
      </div>
    </Section>
  );
}

function CallToAction() {
  return (
    <section aria-labelledby="cta-title" className="mx-auto max-w-6xl px-5 pb-28">
      <Reveal>
        <GlassPanel className="sp-gradient-border px-8 py-14 text-center md:px-16">
          <h2 id="cta-title" className="text-3xl font-bold">Show what you can actually do.</h2>
          <p className="mx-auto mt-4 max-w-xl text-muted">
            Claim a skill, connect a repository, and get a verdict you can explain, backed by your own code.
          </p>
          <div className="mt-8 flex justify-center">
            <ButtonLink to="/signup" size="lg" magnetic>Create a student account</ButtonLink>
          </div>
        </GlassPanel>
      </Reveal>
    </section>
  );
}
