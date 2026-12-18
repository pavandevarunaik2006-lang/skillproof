import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { ArrowLeft, ArrowRight, Check, CircleDot, Pause, Play, RotateCcw, ShieldCheck, X } from "lucide-react";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { CodeSnippet } from "../components/CodeSnippet";
import { EvidenceCard } from "../components/EvidenceCard";
import { SiteFooter } from "../components/SiteFooter";
import { SiteHeader } from "../components/SiteHeader";
import { Button, ButtonLink, EvidenceLadder, IntervalBar, Tag, VerdictPill, cx } from "../design";
import { duration, ease } from "../design/motion";
import type { CardView } from "../lib/review";
import { HeroBackdrop } from "./landing/motion";

/**
 * Demo mode (/demo): one claim followed through the whole product with sample data, no account
 * and no server calls. Each step pairs the real component with an explanation card that says who
 * acts, what happens, and which rule keeps it fair.
 */

interface Step {
  id: string;
  title: string;
  actor: string;
  what: string;
  why: string;
  guardrail: string;
  stage: () => ReactNode;
}

const AUTOPLAY_MS = 9000;

export default function DemoPage() {
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const reduce = useReducedMotion();
  const step = STEPS[index];
  const last = index === STEPS.length - 1;

  const go = useCallback((next: number) => setIndex(Math.max(0, Math.min(STEPS.length - 1, next))), []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLElement && e.target.closest("input, textarea, select")) return;
      if (e.key === "ArrowRight") go(index + 1);
      if (e.key === "ArrowLeft") go(index - 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [index, go]);

  useEffect(() => {
    if (!playing) return;
    if (last) {
      setPlaying(false);
      return;
    }
    const timer = window.setTimeout(() => go(index + 1), AUTOPLAY_MS);
    return () => window.clearTimeout(timer);
  }, [playing, index, last, go]);

  return (
    <div className="relative isolate min-h-dvh overflow-clip bg-canvas">
      <HeroBackdrop />
      <SiteHeader marketing />
      <main id="main" className="relative mx-auto max-w-7xl px-5 py-8 lg:py-10">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="font-serif text-[length:var(--sp-text-2xl)] leading-tight font-semibold">Product demo</h1>
              <Tag>Sample data, not a real student</Tag>
            </div>
            <p className="mt-1 max-w-2xl text-base text-muted">
              Follow one claim, React at intermediate level, from consent to a shareable badge. Use the arrow keys or
              the buttons; nothing here is saved.
            </p>
          </div>
          <div className="flex gap-2">
            <Button variant="secondary" size="sm" icon={playing ? <Pause /> : <Play />} onClick={() => setPlaying((p) => !p)}
              aria-pressed={playing}>
              {playing ? "Pause tour" : "Play tour"}
            </Button>
            <Button variant="ghost" size="sm" icon={<RotateCcw />} onClick={() => { setPlaying(false); go(0); }}>
              Restart
            </Button>
          </div>
        </div>

        <Progress index={index} playing={playing} />

        <div className="mt-6 grid gap-6 lg:grid-cols-[13rem_minmax(0,1fr)_20rem]">
          <nav aria-label="Demo steps" className="order-3 lg:order-1">
            <ol className="grid gap-0.5 sm:grid-cols-2 lg:grid-cols-1">
              {STEPS.map((s, i) => (
                <li key={s.id}>
                  <button
                    type="button"
                    onClick={() => { setPlaying(false); go(i); }}
                    aria-current={i === index ? "step" : undefined}
                    className={cx(
                      "flex w-full items-center gap-2.5 rounded-sm px-2 py-1.5 text-left text-base",
                      i === index ? "bg-accent-soft font-medium text-ink" : "text-muted hover:bg-surface-2 hover:text-ink",
                    )}
                  >
                    <span aria-hidden="true" className={cx(
                      "grid size-5 shrink-0 place-items-center rounded-full border font-mono text-xs",
                      i < index ? "border-supported bg-supported text-on-accent" : i === index ? "border-accent text-accent" : "border-line-strong",
                    )}>
                      {i < index ? <Check className="size-3" strokeWidth={3} /> : i + 1}
                    </span>
                    {s.title}
                  </button>
                </li>
              ))}
            </ol>
          </nav>

          <section aria-labelledby="demo-stage-title" className="order-1 min-w-0 lg:order-2">
            <h2 id="demo-stage-title" className="sr-only">Step {index + 1}: {step.title}</h2>
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={step.id}
                initial={reduce ? { opacity: 0 } : { opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={reduce ? { opacity: 0 } : { opacity: 0, y: -8 }}
                transition={{ duration: duration.base, ease: ease.out }}
                className="rounded-md border border-line bg-surface p-4 shadow-overlay sm:p-5"
              >
                {step.stage()}
              </motion.div>
            </AnimatePresence>
            <div className="mt-4 flex items-center justify-between gap-3">
              <Button variant="secondary" icon={<ArrowLeft />} onClick={() => go(index - 1)} disabled={index === 0}>
                Back
              </Button>
              <p className="font-mono text-sm text-muted" aria-live="polite">Step {index + 1} of {STEPS.length}</p>
              {last ? (
                <ButtonLink to="/signup">Create a student account</ButtonLink>
              ) : (
                <Button onClick={() => go(index + 1)}>
                  Next <ArrowRight aria-hidden="true" className="size-4" />
                </Button>
              )}
            </div>
          </section>

          <aside aria-label="Explanation" className="order-2 lg:order-3">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={step.id}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: duration.fast }}
              >
                <Explanation step={step} index={index} />
              </motion.div>
            </AnimatePresence>
          </aside>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}

function Progress({ index, playing }: { index: number; playing: boolean }) {
  const reduce = useReducedMotion();
  return (
    <div className="mt-5 flex gap-1" aria-hidden="true">
      {STEPS.map((s, i) => (
        <div key={s.id} className="h-1 flex-1 overflow-hidden rounded-full bg-line">
          {i < index && <div className="h-full w-full bg-accent" />}
          {i === index && (
            <motion.div
              key={`${s.id}-${playing}`}
              className="h-full bg-accent"
              initial={{ width: playing && !reduce ? "0%" : "100%" }}
              animate={{ width: "100%" }}
              transition={playing && !reduce ? { duration: AUTOPLAY_MS / 1000, ease: "linear" } : { duration: 0 }}
            />
          )}
        </div>
      ))}
    </div>
  );
}

function Explanation({ step, index }: { step: Step; index: number }) {
  return (
    <div className="rounded-md border border-line bg-surface">
      <div className="border-b border-line px-4 py-3">
        <p className="font-mono text-sm text-accent">Step {index + 1}</p>
        <h3 className="mt-0.5 text-lg font-semibold">{step.title}</h3>
        <p className="mt-1 text-sm text-muted">Who acts: <span className="font-medium text-ink">{step.actor}</span></p>
      </div>
      <dl className="space-y-3 px-4 py-3 text-base">
        <div>
          <dt className="text-sm font-medium text-muted">What happens</dt>
          <dd className="mt-0.5">{step.what}</dd>
        </div>
        <div>
          <dt className="text-sm font-medium text-muted">Why it matters</dt>
          <dd className="mt-0.5">{step.why}</dd>
        </div>
      </dl>
      <div className="flex gap-2.5 border-t border-line bg-accent-soft px-4 py-3 text-base">
        <ShieldCheck aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-accent" />
        <p><span className="font-medium">Safeguard. </span>{step.guardrail}</p>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ stages (sample data)

function StageHeader({ title, aside }: { title: string; aside?: ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
      <p className="text-md font-semibold">{title}</p>
      {aside}
    </div>
  );
}

function ConsentStage() {
  return (
    <>
      <StageHeader title="Before we look at any of your code" aside={<Tag>Consent version v1</Tag>} />
      <ul className="space-y-2 text-base">
        {[
          "Read only the GitHub repositories you choose, read-only.",
          "Analyse that code for evidence of the skills you claim.",
          "Store your viva answers and the results.",
          "Send code and answers, under a pseudonymous ID, to a language model that grades one answer at a time.",
        ].map((t) => (
          <li key={t} className="flex gap-2.5"><Check aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-supported" strokeWidth={2.5} />{t}</li>
        ))}
      </ul>
      <div className="mt-4 flex items-center gap-2.5 rounded-sm border border-accent bg-accent-soft px-3 py-2.5 text-base">
        <span aria-hidden="true" className="grid size-4 place-items-center rounded-xs bg-accent text-on-accent"><Check className="size-3" strokeWidth={3} /></span>
        I have read this and agree to SkillProof using my data for these purposes.
      </div>
      <p className="mt-3 text-sm text-muted">Recorded at 09:02 with the version number. Withdraw or delete everything at any time.</p>
    </>
  );
}

function ClaimStage() {
  const matches = [
    { name: "React", category: "Frontend", best: true },
    { name: "React Native", category: "Mobile", best: false },
    { name: "Redux", category: "Frontend", best: false },
  ];
  return (
    <>
      <StageHeader title="Claim a skill" />
      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_10rem]">
        <div>
          <p className="text-sm font-medium">Skill, as written on the CV</p>
          <p className="mt-1 rounded-sm border border-line-strong px-3 py-2 font-mono text-base">react hooks + context</p>
        </div>
        <div>
          <p className="text-sm font-medium">Level</p>
          <p className="mt-1 rounded-sm border border-line-strong px-3 py-2 text-base">Intermediate</p>
        </div>
      </div>
      <p className="mt-4 mb-1.5 text-sm font-medium">Matches in the skill catalogue</p>
      <ul className="space-y-1.5">
        {matches.map((m, i) => (
          <motion.li
            key={m.name}
            initial={{ opacity: 0, x: -6 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.15 + i * 0.08, duration: duration.base, ease: ease.out }}
            className={cx("flex items-center justify-between rounded-sm border px-3 py-2", m.best ? "border-accent bg-accent-soft" : "border-line")}
          >
            <span className="flex items-center gap-2.5">
              <CircleDot aria-hidden="true" className={cx("size-4", m.best ? "text-accent" : "text-faint")} />
              <span className="font-medium">{m.name}</span>
              <span className="text-sm text-muted">{m.category}</span>
            </span>
            {m.best && <Tag tone="accent">Confident match</Tag>}
          </motion.li>
        ))}
      </ul>
    </>
  );
}

const EVIDENCE_ROWS = [
  { path: "src/hooks/useOrders.ts", lines: "4–12", level: 3, rule: "REACT-HOOK-EFFECT-CLEANUP", share: 100 },
  { path: "src/context/CartContext.tsx", lines: "8–41", level: 3, rule: "REACT-CONTEXT-PROVIDER", share: 92 },
  { path: "src/pages/Checkout.tsx", lines: "15–60", level: 2, rule: "REACT-STATE-FORM", share: 78 },
  { path: "README.md", lines: "3", level: 1, rule: "MENTION", share: 100 },
];

function EvidenceStage() {
  return (
    <>
      <StageHeader title="ClaimCheck: evidence in your own code" aside={<Tag tone="supported">octo-student/shop · 214 files read</Tag>} />
      <div className="overflow-x-auto">
        <table className="w-full min-w-[34rem] text-left text-base">
          <caption className="sr-only">Evidence found for React</caption>
          <thead>
            <tr className="border-b border-line text-sm text-muted">
              <th scope="col" className="py-2 pr-3 font-medium">Where</th>
              <th scope="col" className="py-2 pr-3 font-medium">Level</th>
              <th scope="col" className="py-2 pr-3 font-medium">Rule</th>
              <th scope="col" className="py-2 text-right font-medium">Your share</th>
            </tr>
          </thead>
          <tbody>
            {EVIDENCE_ROWS.map((r, i) => (
              <motion.tr
                key={r.path}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: 0.1 + i * 0.12, duration: duration.base }}
                className="border-b border-line last:border-0"
              >
                <td className="py-2 pr-3 font-mono text-sm">{r.path}:{r.lines}</td>
                <td className="py-2 pr-3"><EvidenceLadder level={r.level} size="sm" /></td>
                <td className="py-2 pr-3 font-mono text-xs text-muted">{r.rule}</td>
                <td className="py-2 text-right font-mono text-sm">{r.share}%</td>
              </motion.tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-sm text-muted">Highest level found: 3, used non-trivially. Next: a viva on this exact code.</p>
    </>
  );
}

const VIVA_CODE = `export function useOrders(userId: string) {
  const [orders, setOrders] = useState<Order[]>([]);
  useEffect(() => {
    let live = true;
    fetchOrders(userId).then((o) => live && setOrders(o));
    return () => { live = false; };
  }, [userId]);
  return orders;
}`;

const ANSWER_BEFORE = "It refetches when the user changes, and ";
const ANSWER_QUOTE = "the live flag stops a slow response from an old user overwriting the new orders";

function VivaStage() {
  return (
    <>
      <StageHeader title="CodeViva · question 2 of 4" aside={<span className="font-mono text-base tabular">1:24 left</span>} />
      <div className="grid gap-4">
        <CodeSnippet code={VIVA_CODE} firstLine={4} highlight={[6, 10]} filePath="src/hooks/useOrders.ts" />
        <div>
          <p className="text-base font-medium">Why does the effect list userId as a dependency, and what does the cleanup do?</p>
          <p className="mt-3 text-sm font-medium">Your answer</p>
          <div className="mt-1 min-h-28 rounded-sm border border-line-strong px-3 py-2 text-base">
            <TypedText text={`${ANSWER_BEFORE}${ANSWER_QUOTE}.`} />
          </div>
          <p className="mt-1.5 text-sm text-muted">Text answers are always allowed. Faculty can extend the timer.</p>
        </div>
      </div>
    </>
  );
}

/** Types the answer once; shows it whole when reduced motion is on. */
function TypedText({ text }: { text: string }) {
  const reduce = useReducedMotion();
  const [shown, setShown] = useState(reduce ? text.length : 0);
  useEffect(() => {
    if (reduce || shown >= text.length) return;
    const t = window.setTimeout(() => setShown((n) => n + 2), 22);
    return () => window.clearTimeout(t);
  }, [shown, text, reduce]);
  return (
    <span>
      <span className="sr-only">{text}</span>
      <span aria-hidden="true">{text.slice(0, shown)}{shown < text.length && <span className="animate-pulse text-accent">▍</span>}</span>
    </span>
  );
}

function GradeStage() {
  const rubric = [
    { score: 0, text: "Wrong or off-topic" },
    { score: 1, text: "Vague, with no reference to the code" },
    { score: 2, text: "Correct and refers to the code" },
    { score: 3, text: "Correct, refers to the code, and explains a trade-off or consequence" },
  ];
  return (
    <>
      <StageHeader title="Grading one answer against the rubric" aside={<Tag tone="supported">3 of 3</Tag>} />
      <blockquote className="rounded-sm border-l-4 border-highlight bg-surface-2 px-3 py-2.5 text-base">
        “{ANSWER_BEFORE}<mark className="sp-mark">{ANSWER_QUOTE}</mark>.”
      </blockquote>
      <p className="mt-1.5 text-sm text-muted">Highlighted: the exact words the grader quoted. The quote is checked to be a real substring of the answer.</p>
      <ol className="mt-4 space-y-1.5">
        {rubric.map((r) => (
          <li key={r.score} className={cx("flex gap-3 rounded-sm border px-3 py-2 text-base", r.score === 3 ? "border-supported bg-supported-soft" : "border-line text-muted")}>
            <span className="font-mono font-semibold">{r.score}</span>{r.text}
          </li>
        ))}
      </ol>
    </>
  );
}

function ModifyStage() {
  const runs = [
    { label: "Before your change", passed: 1, total: 4, ok: false },
    { label: "After your change", passed: 4, total: 4, ok: true },
  ];
  return (
    <>
      <StageHeader title="Modify task, run in the sandbox" aside={<Tag>No network · 1 CPU · 512 MB · 30 s</Tag>} />
      <p className="text-base">Change <span className="font-mono">useOrders</span> so it also returns a <span className="font-mono">loading</span> flag that is true until the first response arrives.</p>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        {runs.map((r, i) => (
          <motion.div
            key={r.label}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2 + i * 0.5, duration: duration.base, ease: ease.out }}
            className={cx("rounded-sm border p-3", r.ok ? "border-supported bg-supported-soft" : "border-line bg-surface-2")}
          >
            <p className="text-sm text-muted">{r.label}</p>
            <p className="mt-1 flex items-center gap-2 text-lg font-semibold">
              {r.ok ? <Check aria-hidden="true" className="size-5 text-supported" strokeWidth={2.5} /> : <X aria-hidden="true" className="size-5 text-muted" />}
              <span className="font-mono tabular">{r.passed} / {r.total}</span> hidden tests pass
            </p>
          </motion.div>
        ))}
      </div>
      <p className="mt-3 text-sm text-muted">The task was used only because its tests failed before and passed with the reference change.</p>
    </>
  );
}

const DEMO_CARD: CardView = {
  claimId: 1,
  skillName: "React",
  claimedLevel: "INTERMEDIATE",
  status: "ASSESSED",
  verdict: {
    id: 1,
    systemState: "SUPPORTED",
    state: "SUPPORTED",
    pointEstimate: 0.83,
    ciLow: 0.66,
    ciHigh: 0.94,
    threshold: 0.6,
    ladderLevel: 5,
    needsReview: false,
    reasons: ["R2_INTERVAL_ABOVE_THRESHOLD"],
    rulesVersion: "rules-v1",
    inputsHash: "0".repeat(64),
    computedAt: "2026-12-18T09:20:00Z",
  },
  observations: [
    { kind: "CODE", score: 1, sourceId: 1 },
    { kind: "VIVA_ANSWER", score: 1, sourceId: 2 },
    { kind: "VIVA_ANSWER", score: 1, sourceId: 3 },
    { kind: "VIVA_ANSWER", score: 0.66667, sourceId: 4 },
    { kind: "VIVA_ANSWER", score: 1, sourceId: 5 },
    { kind: "MODIFY_TASK", score: 1, sourceId: 6 },
  ],
  sessionId: 1,
  answers: [],
  modify: { taskId: 6, status: "DONE", runStatus: "passed", summary: "All hidden tests passed" },
  review: null,
  appeal: null,
  canAppeal: false,
};

function VerdictStage() {
  return (
    <>
      <StageHeader title="EvidenceCard" />
      <EvidenceCard card={DEMO_CARD} linkFor={() => undefined} />
    </>
  );
}

function ReviewStage() {
  return (
    <>
      <StageHeader title="Faculty review desk" aside={<Tag>Flagged: wide interval (another claim)</Tag>} />
      <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_16rem]">
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-3">
            <span className="font-medium">SQL, intermediate</span>
            <VerdictPill state="WEAK" />
          </div>
          <IntervalBar point={0.75} low={0.48} high={0.95} threshold={0.6} tone="weak" />
          <p className="text-base text-muted">Three answers at 2 of 3 and a passed task. The interval reaches below the threshold, so the rules sent it to a person.</p>
        </div>
        <div className="rounded-sm border border-line p-3">
          <p className="text-sm font-medium">Decision</p>
          <p className="mt-2 rounded-sm border border-accent bg-accent-soft px-2.5 py-1.5 text-base">Override → Supported</p>
          <p className="mt-2 rounded-sm border border-line-strong px-2.5 py-1.5 text-sm">The JOIN and index answers were correct; the grader missed the trade-off in answer 3.</p>
          <p className="mt-2 text-xs text-muted">Saved beside the system verdict, never over it. The student sees the note.</p>
        </div>
      </div>
    </>
  );
}

function BadgeStage() {
  return (
    <>
      <StageHeader title="LiveProof badge, public page" aside={<span className="font-mono text-sm text-muted">skillproof.app/badge/k3J…</span>} />
      <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_14rem]">
        <article className="space-y-3">
          <p className="font-serif text-xl font-semibold">React, intermediate</p>
          <div className="flex flex-wrap items-center gap-3"><VerdictPill state="SUPPORTED" /><EvidenceLadder level={5} size="sm" /></div>
          <IntervalBar point={0.83} low={0.66} high={0.94} threshold={0.6} tone="supported" />
          <p className="text-sm text-muted">No code, file paths or email are shown. The holder's name appears only if they typed one.</p>
        </article>
        <div className="rounded-sm border border-line p-3">
          <p className="text-sm font-medium">Ask for a re-check</p>
          <p className="mt-1 text-sm text-muted">The student must accept, then takes a fresh 3-question viva on code they were not asked about before.</p>
          <p className="mt-2 rounded-sm border border-line-strong px-2.5 py-1.5 text-sm text-muted">recruiter@company.example</p>
          <p className="mt-2 rounded-sm bg-accent px-2.5 py-1.5 text-center text-sm font-medium text-on-accent">Request re-check</p>
        </div>
      </div>
    </>
  );
}

const STEPS: Step[] = [
  {
    id: "consent",
    title: "Consent",
    actor: "Student",
    what: "The student reads a versioned consent text and agrees before anything is collected.",
    why: "Under the DPDP Act 2023, processing needs a clear purpose and free, specific consent.",
    guardrail: "No GitHub call happens until consent is active; it can be withdrawn and all data deleted.",
    stage: ConsentStage,
  },
  {
    id: "claim",
    title: "Claim a skill",
    actor: "Student, then the catalogue matcher",
    what: "Free text from the CV is matched to one of 50 catalogue skills, and the student picks a level.",
    why: "A fixed catalogue means each skill has known analyzer rules and a threshold for each level.",
    guardrail: "Only the student's chosen skill and level are recorded; matching never guesses silently.",
    stage: ClaimStage,
  },
  {
    id: "evidence",
    title: "Find evidence",
    actor: "ClaimCheck analyzer rules",
    what: "The chosen repositories are cloned read-only; each rule marks lines that use the skill and rates them on the evidence ladder.",
    why: "It ties the claim to specific files and lines the student wrote, using git authorship.",
    guardrail: "Rules, not a language model, set evidence levels. No match means “no evidence found”, never “false”.",
    stage: EvidenceStage,
  },
  {
    id: "viva",
    title: "Explain the code",
    actor: "Student; questions written by the LLM",
    what: "CodeViva asks 3–5 timed questions about the exact code ClaimCheck found.",
    why: "Owning a repository is not the same as understanding it; explaining it is.",
    guardrail: "The model sees only code and answers under a pseudonymous ID, never a name, email or USN.",
    stage: VivaStage,
  },
  {
    id: "grade",
    title: "Grade one answer",
    actor: "LLM grader, checked by code",
    what: "Each answer is scored 0–3 against a fixed rubric, and the grader must quote the words it relied on.",
    why: "A quote makes every grade checkable by the student and by faculty.",
    guardrail: "Output is schema-checked and the quote must appear in the answer; otherwise faculty grade it.",
    stage: GradeStage,
  },
  {
    id: "modify",
    title: "Change the code",
    actor: "Student; tests run in the sandbox",
    what: "One small change request, checked by hidden tests in an isolated container.",
    why: "Changing code correctly is stronger evidence than describing it.",
    guardrail: "The sandbox has no network, 1 CPU, 512 MB and a 30-second limit; commands are fixed.",
    stage: ModifyStage,
  },
  {
    id: "verdict",
    title: "Verdict",
    actor: "EvidenceScorer (plain, tested Java)",
    what: "All observations combine into a Beta posterior: an estimate, a 90% interval and a verdict against the level's threshold.",
    why: "The interval shows how sure the system is, so little evidence reads as uncertainty, not low ability.",
    guardrail: "The language model never sets a verdict. Insufficient evidence is neutral, and there are no cheating labels.",
    stage: VerdictStage,
  },
  {
    id: "review",
    title: "Faculty review",
    actor: "Faculty member",
    what: "Wide intervals, disagreeing signals and ungraded answers go to a review queue; students can also appeal.",
    why: "People decide the doubtful cases, with the full evidence in front of them.",
    guardrail: "A faculty decision is stored beside the system verdict, never over it, with a required note.",
    stage: ReviewStage,
  },
  {
    id: "badge",
    title: "Share a badge",
    actor: "Student, then a recruiter",
    what: "A Supported claim can become a public badge that anyone can ask to re-check with a fresh short viva.",
    why: "A recruiter gets evidence that can be tested again, not just a certificate.",
    guardrail: "The badge page shows no code, paths or email, and a re-check never rewrites the verdict.",
    stage: BadgeStage,
  },
];
