import { Inbox } from "lucide-react";
import { useState, type ReactNode } from "react";
import { CodeSnippet } from "../components/CodeSnippet";
import { EvidenceCard } from "../components/EvidenceCard";
import { SiteHeader } from "../components/SiteHeader";
import {
  Button,
  ChoiceRow,
  DataTable,
  EmptyState,
  ErrorNote,
  EvidenceLadder,
  Input,
  IntervalBar,
  Label,
  Loading,
  ConfirmDialog,
  Modal,
  Notice,
  Panel,
  Select,
  Tabs,
  Tag,
  Textarea,
  useToast,
  VerdictPill,
  type Column,
  type VerdictState,
} from "../design";
import type { CardView } from "../lib/review";

/** Living style guide (/design): every token and component, in both themes via the header toggle. */
export default function DesignGuidePage() {
  return (
    <div className="min-h-dvh bg-canvas">
      <SiteHeader />
      <main id="main" className="mx-auto max-w-5xl px-5 py-12">
        <h1 className="font-serif text-[length:var(--sp-text-3xl)] font-semibold">Design system</h1>
        <p className="mt-3 max-w-2xl text-md text-muted">
          Tokens live in <code className="font-mono text-ink">src/design/tokens.css</code>; components in{" "}
          <code className="font-mono text-ink">src/design/components</code>. The direction is described in{" "}
          <code className="font-mono text-ink">docs/REDESIGN.md</code>. Use the theme toggle in the header to check both
          themes; a unit test checks every text colour for WCAG AA contrast.
        </p>
        <Colours />
        <Typography />
        <Buttons />
        <Status />
        <Instruments />
        <Forms />
        <Surfaces />
        <TabsAndTable />
        <CodeBlockDemo />
        <EvidenceCardDemo />
      </main>
    </div>
  );
}

function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-14" aria-labelledby={`dg-${title}`}>
      <h2 id={`dg-${title}`} className="border-b border-line pb-2 text-xl font-semibold">
        {title}
      </h2>
      <div className="mt-5">{children}</div>
    </section>
  );
}

const swatches: { token: string; use: string }[] = [
  { token: "canvas", use: "Page background" },
  { token: "surface", use: "Panels, tables" },
  { token: "surface-2", use: "Hover, code headers" },
  { token: "line", use: "Borders, rules" },
  { token: "ink", use: "Text" },
  { token: "ink-muted", use: "Secondary text" },
  { token: "accent", use: "Links, primary actions, focus" },
  { token: "highlight", use: "Evidence the system relied on" },
  { token: "supported", use: "Supported" },
  { token: "weak", use: "Weak evidence" },
  { token: "insufficient", use: "Insufficient evidence (neutral)" },
  { token: "danger", use: "Errors, destructive actions" },
];

function Colours() {
  return (
    <Block title="Colour">
      <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
        {swatches.map((s) => (
          <li key={s.token}>
            <div className="h-12 rounded-sm border border-line" style={{ background: `var(--sp-${s.token})` }} />
            <p className="mt-1.5 font-mono text-xs">--sp-{s.token}</p>
            <p className="text-sm text-muted">{s.use}</p>
          </li>
        ))}
      </ul>
    </Block>
  );
}

function Typography() {
  return (
    <Block title="Type">
      <div className="space-y-3">
        <p className="font-serif text-display leading-none font-semibold">Source Serif 4, display</p>
        <p className="font-serif text-[length:var(--sp-text-2xl)] font-semibold">Serif heading for records and the public site</p>
        <p className="text-2xl font-semibold">IBM Plex Sans, page title (1.728rem)</p>
        <p className="text-md font-semibold">Panel title (1rem, semibold)</p>
        <p className="max-w-prose text-base">
          Body text is 14 px in the app and 15 to 16 px on reading pages, with a 1.2 scale. Sentence case everywhere;
          no tracked capitals.
        </p>
        <p className="font-mono text-sm">IBM Plex Mono: src/hooks/useOrders.ts:6–10, 0.83 (0.66–0.94)</p>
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
        <Button variant="danger">Delete</Button>
        <Button size="sm">Small</Button>
        <Button size="lg">Large</Button>
        <Button disabled>Disabled</Button>
      </div>
    </Block>
  );
}

function Status() {
  const states: VerdictState[] = ["SUPPORTED", "WEAK", "INSUFFICIENT", "UNDER_REVIEW"];
  return (
    <Block title="Status">
      <p className="mb-4 max-w-2xl text-muted">
        Square tags annotate a record. Verdicts describe evidence, never intent: there is no “false” or “failed” state,
        and Insufficient evidence is neutral grey.
      </p>
      <div className="flex flex-wrap gap-2">
        {states.map((s) => <VerdictPill key={s} state={s} />)}
        <Tag>Neutral</Tag>
        <Tag tone="accent">Accent</Tag>
        <Tag tone="danger">Danger</Tag>
      </div>
    </Block>
  );
}

function Instruments() {
  return (
    <Block title="Evidence instruments">
      <div className="grid gap-8 md:grid-cols-2">
        <div>
          <p className="mb-3 text-sm font-medium">Evidence ladder</p>
          <div className="space-y-2">
            <EvidenceLadder level={null} />
            {[0, 1, 2, 3, 4, 5].map((l) => <EvidenceLadder key={l} level={l} />)}
          </div>
        </div>
        <div>
          <p className="mb-3 text-sm font-medium">Interval scale</p>
          <div className="space-y-5">
            <IntervalBar point={0.83} low={0.66} high={0.94} threshold={0.6} tone="supported" />
            <IntervalBar point={0.75} low={0.48} high={0.95} threshold={0.6} tone="weak" />
            <IntervalBar point={0.33} low={0.03} high={0.78} threshold={0.6} tone="insufficient" />
            <IntervalBar point={0.5} low={0.3} high={0.7} compact />
          </div>
        </div>
      </div>
    </Block>
  );
}

function Forms() {
  const [level, setLevel] = useState("INTERMEDIATE");
  return (
    <Block title="Forms">
      <div className="grid max-w-3xl gap-5 sm:grid-cols-2">
        <div>
          <Label htmlFor="dg-input" hint="Write it the way you would on a CV." hintId="dg-input-hint">Skill</Label>
          <Input id="dg-input" className="mt-1" placeholder="Spring Boot REST APIs" aria-describedby="dg-input-hint" />
        </div>
        <div>
          <Label htmlFor="dg-select">Level</Label>
          <Select id="dg-select" className="mt-1" value={level} onChange={(e) => setLevel(e.target.value)}>
            <option value="BEGINNER">Beginner</option>
            <option value="INTERMEDIATE">Intermediate</option>
            <option value="ADVANCED">Advanced</option>
          </Select>
        </div>
        <div className="sm:col-span-2">
          <Label htmlFor="dg-textarea">Answer</Label>
          <Textarea id="dg-textarea" className="mt-1" rows={3} />
        </div>
        <fieldset className="space-y-1.5 sm:col-span-2">
          <legend className="mb-1.5 text-sm font-medium">Choice rows</legend>
          <ChoiceRow type="radio" name="dg-choice" defaultChecked description="Language">Java</ChoiceRow>
          <ChoiceRow type="radio" name="dg-choice" description="Framework">Spring Boot</ChoiceRow>
        </fieldset>
        <div className="sm:col-span-2">
          <ErrorNote message="The answer is empty. Write at least one sentence." />
        </div>
      </div>
    </Block>
  );
}

function Surfaces() {
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [confirming, setConfirming] = useState(false);
  return (
    <Block title="Surfaces, states and overlays">
      <div className="grid gap-6 md:grid-cols-2">
        <Panel title="Panel" description="A titled region with an optional action." actions={<Button size="sm" variant="secondary">Action</Button>}>
          <p className="text-muted">Panels are separated by rules, not shadows. Only overlays cast a shadow.</p>
        </Panel>
        <Panel title="Empty state">
          <EmptyState icon={<Inbox />} title="No claims yet" actions={<Button size="sm">Claim a skill</Button>} className="px-0 py-2">
            Each empty screen says what to do next.
          </EmptyState>
        </Panel>
        <Panel title="Loading">
          <Loading />
        </Panel>
        <Panel title="Notice and overlays">
          <Notice tone="accent">Practice vivas never change your verdict.</Notice>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button size="sm" variant="secondary" onClick={() => setOpen(true)}>Open dialog</Button>
            <Button size="sm" variant="danger" onClick={() => setConfirming(true)}>Confirm a deletion</Button>
            <Button size="sm" variant="secondary" onClick={() => toast("Claim added: SQL.", "success")}>Show toast</Button>
          </div>
        </Panel>
      </div>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Delete this badge?"
        footer={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)}>Keep it</Button>
            <Button variant="danger" onClick={() => setOpen(false)}>Delete badge</Button>
          </>
        }
      >
        <p>The public link will stop working. Your EvidenceCard is not changed.</p>
      </Modal>
      <ConfirmDialog
        open={confirming}
        title="Delete certificate.pdf?"
        confirmLabel="Delete document"
        onCancel={() => setConfirming(false)}
        onConfirm={() => setConfirming(false)}
      >
        ConfirmDialog: Cancel has focus first, and the button names the action.
      </ConfirmDialog>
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
  { id: 2, skill: "SQL", state: "WEAK", estimate: 0.75 },
  { id: 3, skill: "Docker", state: "INSUFFICIENT", estimate: 0.33 },
];

const demoColumns: Column<DemoRow>[] = [
  { key: "skill", header: "Skill", render: (r) => <span className="font-medium">{r.skill}</span> },
  { key: "state", header: "Verdict", render: (r) => <VerdictPill state={r.state} /> },
  { key: "estimate", header: "Estimate", render: (r) => <span className="font-mono">{r.estimate.toFixed(2)}</span>, align: "right" },
];

function TabsAndTable() {
  return (
    <Block title="Tabs and data table">
      <Tabs
        label="Demo tabs"
        items={[
          { id: "table", label: "Data table", content: <DataTable caption="Sample claims" columns={demoColumns} rows={demoRows} rowKey={(r) => r.id} /> },
          {
            id: "empty",
            label: "Empty table",
            content: <DataTable caption="Review queue" columns={demoColumns} rows={[]} rowKey={(r) => r.id} empty="Nothing waiting for review." />,
          },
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
    <Block title="Code snippet">
      <p className="mb-4 max-w-2xl text-muted">
        Read-only code with line numbers. The lines a viva question is about are highlighted and named for screen
        readers. No motion.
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
    <Block title="EvidenceCard">
      <p className="mb-4 max-w-2xl text-muted">
        The verdict, the 90% interval against the threshold, the reasons in plain words, every observation with a link
        to its source, and the limits. Calm: no motion. Sample data.
      </p>
      <Panel title="EvidenceCard" description="Case A of the scoring table: three answers at 2 of 3 and a passed task.">
        <EvidenceCard card={demoCard} linkFor={(o) => `#demo-${o.kind.toLowerCase()}-${o.sourceId}`} />
      </Panel>
    </Block>
  );
}
