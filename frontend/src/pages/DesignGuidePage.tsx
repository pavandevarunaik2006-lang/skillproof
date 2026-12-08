import { useState, type ReactNode } from "react";
import { CodeSnippet } from "../components/CodeSnippet";
import { EvidenceCard } from "../components/EvidenceCard";
import type { CardView } from "../lib/review";
import { SiteHeader } from "../components/SiteHeader";
import {
  Badge,
  Button,
  Card,
  DataTable,
  GlassPanel,
  IntervalBar,
  Modal,
  Stat,
  Tabs,
  useToast,
  VerdictPill,
  type Column,
  type VerdictState,
} from "../design";

/** Living style guide (/design): every token and component, in both themes via the header toggle. */
export default function DesignGuidePage() {
  return (
    <>
      <SiteHeader />
      <main id="main" className="mx-auto max-w-6xl px-5 py-16">
        <h1 className="text-4xl font-bold">Design system</h1>
        <p className="mt-3 max-w-2xl text-muted">
          Tokens live in <code className="font-mono text-accent">src/design/tokens.css</code>; components in{" "}
          <code className="font-mono text-accent">src/design/components</code>. Use the theme toggle in the header to
          check both themes. A unit test checks every text colour for WCAG AA contrast.
        </p>
        <Colours />
        <Typography />
        <Buttons />
        <Verdicts />
        <Panels />
        <Overlays />
        <TabsAndTable />
        <CodeBlockDemo />
        <EvidenceCardDemo />
      </main>
    </>
  );
}

function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-16" aria-labelledby={`dg-${title}`}>
      <h2 id={`dg-${title}`} className="border-b border-glass-border pb-3 text-2xl font-bold">
        {title}
      </h2>
      <div className="mt-6">{children}</div>
    </section>
  );
}

const swatches = [
  "bg", "bg-raised", "surface", "surface-2", "text", "text-muted", "text-faint",
  "cyan", "violet", "accent-text", "supported", "weak", "insufficient", "danger",
];

function Colours() {
  return (
    <Block title="Colour">
      <ul className="grid grid-cols-2 gap-4 sm:grid-cols-4 lg:grid-cols-7">
        {swatches.map((name) => (
          <li key={name}>
            <div className="h-16 rounded-md border border-glass-border" style={{ background: `var(--sp-${name})` }} />
            <p className="mt-2 font-mono text-xs text-muted">--sp-{name}</p>
          </li>
        ))}
      </ul>
    </Block>
  );
}

function Typography() {
  return (
    <Block title="Type">
      <div className="space-y-4">
        <p className="font-display text-display leading-none font-bold">Display · Space Grotesk</p>
        <p className="font-display text-[length:var(--sp-text-3xl)] font-bold">Heading 2 · 2.441rem</p>
        <p className="font-display text-[length:var(--sp-text-2xl)] font-medium">Heading 3 · 1.953rem</p>
        <p className="text-lg">Body large · Inter · 1.25rem. Readable at length, with tabular numbers: 0.83 [0.64, 0.96]</p>
        <p className="text-muted">Body muted · 1rem. Supporting text and descriptions.</p>
        <p className="font-mono text-sm text-accent">Mono · src/hooks/useOrders.ts:4-12</p>
      </div>
    </Block>
  );
}

function Buttons() {
  return (
    <Block title="Buttons">
      <div className="flex flex-wrap items-center gap-3">
        <Button>Primary</Button>
        <Button variant="secondary">Secondary</Button>
        <Button variant="ghost">Ghost</Button>
        <Button magnetic>Magnetic</Button>
        <Button className="sp-gradient-border" variant="secondary">Gradient border</Button>
        <Button size="sm">Small</Button>
        <Button size="lg">Large</Button>
        <Button disabled>Disabled</Button>
      </div>
    </Block>
  );
}

function Verdicts() {
  const states: VerdictState[] = ["SUPPORTED", "WEAK", "INSUFFICIENT", "UNDER_REVIEW"];
  return (
    <Block title="Badges, verdicts and intervals">
      <div className="flex flex-wrap gap-3">
        {states.map((s) => (
          <VerdictPill key={s} state={s} />
        ))}
        <Badge>Neutral</Badge>
        <Badge tone="accent">Accent</Badge>
        <Badge tone="danger">Danger</Badge>
      </div>
      <div className="mt-8 grid gap-8 md:grid-cols-2">
        <Card>
          <p className="mb-3 text-sm text-muted">Supported: lower bound above the Intermediate threshold</p>
          <IntervalBar point={0.83} low={0.64} high={0.96} threshold={0.6} />
        </Card>
        <Card>
          <p className="mb-3 text-sm text-muted">Weak, wide interval (would be flagged for review)</p>
          <IntervalBar point={0.73} low={0.49} high={0.92} threshold={0.6} />
        </Card>
      </div>
    </Block>
  );
}

function Panels() {
  return (
    <Block title="Surfaces and stats">
      <div className="grid gap-6 md:grid-cols-3">
        <Card>
          <h3 className="font-bold">Card</h3>
          <p className="mt-2 text-sm text-muted">Solid surface for app content.</p>
        </Card>
        <GlassPanel>
          <h3 className="font-bold">Glass panel</h3>
          <p className="mt-2 text-sm text-muted">Frosted, for the marketing site.</p>
        </GlassPanel>
        <GlassPanel>
          <Stat label="Faculty ratings inside the interval (target)" value={80} suffix="%" />
        </GlassPanel>
      </div>
    </Block>
  );
}

function Overlays() {
  const [open, setOpen] = useState(false);
  const toast = useToast();
  return (
    <Block title="Modal and toast">
      <div className="flex flex-wrap gap-3">
        <Button variant="secondary" onClick={() => setOpen(true)}>Open modal</Button>
        <Button variant="secondary" onClick={() => toast("Consent recorded.", "success")}>Show toast</Button>
        <Button variant="secondary" onClick={() => toast("Could not reach the server.", "error")}>Error toast</Button>
      </div>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Request a review"
        footer={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
            <Button onClick={() => setOpen(false)}>Send request</Button>
          </>
        }
      >
        A faculty member will look at this verdict, the evidence and your answers. The card shows "Under review" until
        they decide.
      </Modal>
    </Block>
  );
}

interface DemoRow {
  id: number;
  skill: string;
  state: VerdictState;
  estimate: number;
}

const demoRows: DemoRow[] = [
  { id: 1, skill: "React", state: "SUPPORTED", estimate: 0.83 },
  { id: 2, skill: "SQL", state: "INSUFFICIENT", estimate: 0.41 },
  { id: 3, skill: "Spring Boot", state: "WEAK", estimate: 0.66 },
];

const demoColumns: Column<DemoRow>[] = [
  { key: "skill", header: "Skill", render: (r) => r.skill },
  { key: "state", header: "Verdict", render: (r) => <VerdictPill state={r.state} /> },
  { key: "estimate", header: "Estimate", render: (r) => r.estimate.toFixed(2), align: "right" },
];

function TabsAndTable() {
  return (
    <Block title="Tabs and data table">
      <Tabs
        label="Demo tabs"
        items={[
          { id: "table", label: "Data table", content: <DataTable caption="Demo claims" columns={demoColumns} rows={demoRows} rowKey={(r) => r.id} /> },
          { id: "empty", label: "Empty state", content: <DataTable caption="Review queue" columns={demoColumns} rows={[]} rowKey={(r) => r.id} empty="No flagged cards. Nice." /> },
        ]}
      />
    </Block>
  );
}

const demoCode = [
  "@GetMapping(\"/{id}\")",
  "public OrderView get(@PathVariable long id) {",
  "    return orders.findById(id)",
  "            .map(OrderView::from)",
  "            .orElseThrow(() -> new NotFound(id));",
  "}",
].join("\n");

function CodeBlockDemo() {
  return (
    <Block title="Code snippet (viva screens)">
      <p className="mb-4 max-w-2xl text-muted">
        Read-only code with line numbers. The lines a viva question is about are tinted and named for screen readers.
        No motion.
      </p>
      <CodeSnippet code={demoCode} firstLine={40} highlight={[42, 44]} filePath="src/main/java/shop/OrderController.java" />
    </Block>
  );
}

/** Case A of the scoring table (docs/DECISIONS.md D1, D39): three 2/3 answers and a passed task. */
const demoCard: CardView = {
  claimId: 1,
  skillName: "SQL",
  claimedLevel: "INTERMEDIATE",
  status: "UNDER_REVIEW",
  verdict: {
    id: 1,
    systemState: "WEAK",
    state: "WEAK",
    pointEstimate: 0.75,
    ciLow: 0.4793,
    ciHigh: 0.94662,
    threshold: 0.6,
    ladderLevel: 5,
    needsReview: true,
    reasons: ["R3_INTERVAL_BELOW_THRESHOLD", "F1_WIDE_INTERVAL"],
    rulesVersion: "rules-v1",
    inputsHash: "0".repeat(64),
    computedAt: "2026-12-08T10:00:00Z",
  },
  observations: [
    { kind: "CODE", score: 1, sourceId: 900 },
    { kind: "VIVA_ANSWER", score: 0.66667, sourceId: 80 },
    { kind: "VIVA_ANSWER", score: 0.66667, sourceId: 81 },
    { kind: "VIVA_ANSWER", score: 0.66667, sourceId: 82 },
    { kind: "MODIFY_TASK", score: 1, sourceId: 60 },
    { kind: "MODIFY_TASK", score: 1, sourceId: 60 },
  ],
  sessionId: 30,
  answers: [
    { answerId: 80, position: 1, question: "Why a JOIN here?", filePath: "db.py", lineStart: 3, lineEnd: 9, score: 2, scoredBy: "LLM", late: false },
    { answerId: 81, position: 2, question: "What does the commit protect?", filePath: "db.py", lineStart: 10, lineEnd: 14, score: 2, scoredBy: "LLM", late: false },
    { answerId: 82, position: 3, question: "Why an index on email?", filePath: "schema.sql", lineStart: 1, lineEnd: 4, score: 2, scoredBy: "FACULTY", late: true },
  ],
  modify: { taskId: 60, status: "DONE", runStatus: "passed", summary: "All hidden tests passed" },
  review: null,
  appeal: null,
  canAppeal: false,
};

function EvidenceCardDemo() {
  return (
    <Block title="EvidenceCard (app screens)">
      <p className="mb-4 max-w-2xl text-muted">
        The verdict, the 90% interval against the threshold, the reasons in plain words, every observation with a link
        to its source, and the limits. Calm: no motion.
      </p>
      <EvidenceCard card={demoCard} linkFor={(o) => `#demo-${o.kind.toLowerCase()}-${o.sourceId}`} />
    </Block>
  );
}
