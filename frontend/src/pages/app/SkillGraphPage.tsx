import { Maximize2, Minus, Plus, Search } from "lucide-react";
import { useReducedMotion } from "motion/react";
import type React from "react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router";
import { AppLayout, errorText } from "../../components/AppLayout";
import { ButtonLink, EmptyState, ErrorNote, Loading, Panel, Tag, cx, type Tone } from "../../design";
import { useAuth } from "../../lib/auth";
import { CLAIM_LEVELS } from "../../lib/intake";
import { NODE_STATE_TEXT, useSkillGraph, type GraphNode, type SkillGraph } from "../../lib/m4";

/** Token per node state; read at runtime so the graph follows the light and dark themes. */
const STATE_TOKEN: Record<string, string> = {
  SUPPORTED: "--sp-supported",
  WEAK: "--sp-weak",
  INSUFFICIENT: "--sp-insufficient",
  NOT_ASSESSED: "--sp-accent",
  NONE: "--sp-surface-2",
};

const STATE_TONE: Record<string, Tone> = {
  SUPPORTED: "supported",
  WEAK: "weak",
  INSUFFICIENT: "insufficient",
  NOT_ASSESSED: "accent",
  NONE: "neutral",
};

function token(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

const stateKey = (node: GraphNode) => node.state ?? "NONE";
const levelLabel = (level: GraphNode["claimedLevel"]) => CLAIM_LEVELS.find((l) => l.value === level)?.label ?? level;
const sentence = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/**
 * FR-SG-1: the 50 catalogue skills and their prerequisite links, coloured by the state each
 * claimed skill's EvidenceCard shows. A calm app screen: the layout is computed once, with no
 * animation; selecting a skill shows its details beside the drawing, and the list below the
 * drawing carries the same content in text.
 */
export default function SkillGraphPage() {
  const graph = useSkillGraph();
  const { me } = useAuth();
  const student = me?.user.role === "STUDENT";
  const [selected, setSelected] = useState<number | null>(null);

  return (
    <AppLayout
      width="wide"
      title="Skill graph"
      intro="Every skill SkillProof checks, with arrows from a skill to the skills that build on it. Hover to see neighbours; pick a skill to trace everything it needs first."
    >
      {graph.isLoading && <Loading label="Loading the graph…" />}
      {graph.error && <ErrorNote message={errorText(graph.error)} />}
      {graph.data && (
        <>
          <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 xl:grid-cols-[minmax(0,1fr)_18rem]">
            <Panel title="Map" description={student ? <Legend graph={graph.data} /> : "Arrows point from a skill to the skills that build on it."} flush>
              <GraphExplorer graph={graph.data} selected={selected} onSelect={setSelected} student={student} />
            </Panel>
            <div className="xl:sticky xl:top-[calc(var(--sp-topbar)+1.5rem)]">
              <SelectedSkill graph={graph.data} id={selected} student={student} />
            </div>
          </div>
          <SkillList graph={graph.data} />
        </>
      )}
    </AppLayout>
  );
}

function Legend({ graph }: { graph: SkillGraph }) {
  const counts = useMemo(() => {
    const out: Record<string, number> = {};
    graph.nodes.forEach((n) => (out[stateKey(n)] = (out[stateKey(n)] ?? 0) + 1));
    return out;
  }, [graph]);
  return (
    <ul aria-label="Legend" className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm">
      {Object.keys(STATE_TOKEN).map((key) => (
        <li key={key} className="flex items-center gap-1.5">
          <span aria-hidden="true" className="inline-block size-2.5 rounded-full border border-line-strong" style={{ background: `var(${STATE_TOKEN[key]})` }} />
          {NODE_STATE_TEXT[key]} ({counts[key] ?? 0})
        </li>
      ))}
    </ul>
  );
}

type Layout = "prerequisites" | "categories";

// The parts of Cytoscape this page uses, typed loosely so the library stays a lazy import.
interface CyElements {
  addClass: (c: string) => CyElements;
  removeClass: (c: string) => CyElements;
  union: (other: CyElements) => CyElements;
  length: number;
}
interface CyNode extends CyElements {
  id: () => string;
  data: (key: string) => string;
  closedNeighborhood: () => CyElements;
  predecessors: () => CyElements;
  successors: () => CyElements;
  renderedPosition: () => { x: number; y: number };
}
interface Cy {
  elements: () => CyElements;
  nodes: (selector?: string) => CyElements & { forEach: (fn: (n: CyNode) => void) => void };
  getElementById: (id: string) => CyNode;
  on: (event: string, selectorOrHandler: unknown, handler?: unknown) => void;
  layout: (options: object) => { run: () => void };
  animate: (options: object) => void;
  zoom: () => number;
  fit: (eles?: unknown, padding?: number) => void;
  width: () => number;
  height: () => number;
  batch: (fn: () => void) => void;
  destroy: () => void;
}

function layoutOptions(layout: Layout, animate: boolean) {
  const motion = { animate, animationDuration: 550, animationEasing: "ease-out-cubic", fit: true, padding: 30 };
  if (layout === "categories") {
    // One circle, with each category's skills side by side.
    return { name: "circle", spacingFactor: 0.9, sort: (a: CyNode, b: CyNode) => Number(a.data("ring")) - Number(b.data("ring")) || a.data("label").localeCompare(b.data("label")), ...motion };
  }
  return { name: "breadthfirst", directed: true, spacingFactor: 1.35, ...motion };
}

function GraphExplorer({ graph, selected, onSelect, student }: {
  graph: SkillGraph;
  selected: number | null;
  onSelect: (id: number | null) => void;
  student: boolean;
}) {
  const container = useRef<HTMLDivElement>(null);
  const cyRef = useRef<Cy | null>(null);
  const reduce = useReducedMotion();
  const [failed, setFailed] = useState(false);
  const [ready, setReady] = useState(false);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<string | null>(null);
  const [mineOnly, setMineOnly] = useState(false);
  const [layout, setLayout] = useState<Layout>("prerequisites");
  const [hover, setHover] = useState<{ node: GraphNode; x: number; y: number } | null>(null);
  const categories = useMemo(() => [...new Set(graph.nodes.map((n) => n.category))].sort(), [graph]);
  const byId = useMemo(() => new Map(graph.nodes.map((n) => [String(n.id), n])), [graph]);

  useEffect(() => {
    let destroyed = false;
    import("cytoscape")
      .then(({ default: cytoscape }) => {
        if (destroyed || !container.current) return;
        const accent = token("--sp-accent");
        const cy = cytoscape({
          container: container.current,
          elements: [
            ...graph.nodes.map((n) => ({
              data: { id: String(n.id), label: n.name, state: stateKey(n), category: n.category, ring: categories.indexOf(n.category), claimed: n.claimId ? "yes" : "no" },
            })),
            ...graph.edges.map((e) => ({
              data: { id: `${e.from}-${e.to}`, source: String(e.from), target: String(e.to), type: e.type },
            })),
          ],
          layout: layoutOptions("prerequisites", false),
          style: [
            {
              selector: "node",
              style: {
                label: "data(label)",
                "font-size": 9,
                "font-family": token("--sp-font-sans"),
                color: token("--sp-ink"),
                "text-valign": "bottom",
                "text-margin-y": 3,
                "text-wrap": "wrap",
                "text-max-width": "70px",
                "min-zoomed-font-size": 6,
                width: 16,
                height: 16,
                "border-width": 1,
                "border-color": token("--sp-line-strong"),
                "background-color": (node: { data: (key: string) => string }) => token(STATE_TOKEN[node.data("state")]),
                "transition-property": "opacity, width, height, border-width",
                "transition-duration": reduce ? 0 : 180,
              },
            },
            { selector: 'node[claimed = "yes"]', style: { width: 24, height: 24, "font-weight": "bold", "border-width": 2 } },
            {
              selector: 'node[state = "SUPPORTED"]',
              style: { "underlay-color": token("--sp-supported"), "underlay-opacity": 0.18, "underlay-padding": 7, "underlay-shape": "ellipse" },
            },
            {
              selector: "edge",
              style: {
                width: 1,
                "line-color": token("--sp-ink-faint"),
                "target-arrow-color": token("--sp-ink-faint"),
                "target-arrow-shape": "triangle",
                "arrow-scale": 0.8,
                "curve-style": "bezier",
                opacity: 0.45,
                "transition-property": "opacity, line-color, width",
                "transition-duration": reduce ? 0 : 180,
              },
            },
            { selector: 'edge[type = "RELATED"]', style: { "line-style": "dashed", "target-arrow-shape": "none" } },
            { selector: ".faded", style: { opacity: 0.12 } },
            { selector: "edge.faded", style: { opacity: 0.05 } },
            { selector: "node.hidden-by-filter", style: { opacity: 0.08, label: "" } },
            { selector: "edge.hidden-by-filter", style: { opacity: 0.03 } },
            { selector: "edge.lit", style: { "line-color": accent, "target-arrow-color": accent, width: 2, opacity: 1 } },
            { selector: "node.lit", style: { "border-color": accent, "border-width": 2, opacity: 1 } },
            { selector: "node.match", style: { "border-color": accent, "border-width": 3 } },
            { selector: "node:selected", style: { "border-width": 4, "border-color": token("--sp-ink"), width: 28, height: 28 } },
          ],
          minZoom: 0.3,
          maxZoom: 2.5,
          boxSelectionEnabled: false,
        }) as unknown as Cy;

        cy.on("tap", "node", (event: { target: CyNode }) => onSelect(Number(event.target.id())));
        cy.on("tap", (event: { target: unknown }) => {
          if (event.target === cy) onSelect(null);
        });
        cy.on("mouseover", "node", (event: { target: CyNode }) => {
          const node = event.target;
          const position = node.renderedPosition();
          const data = byId.get(node.id());
          if (data) setHover({ node: data, x: position.x, y: position.y });
          cy.batch(() => {
            cy.elements().addClass("faded");
            node.closedNeighborhood().removeClass("faded").addClass("lit");
          });
        });
        cy.on("mouseout", "node", () => {
          setHover(null);
          cy.batch(() => cy.elements().removeClass("faded").removeClass("lit"));
        });
        cy.on("viewport", () => setHover(null));
        cyRef.current = cy;
        setReady(true);
      })
      .catch(() => setFailed(true));
    return () => {
      destroyed = true;
      cyRef.current?.destroy();
      cyRef.current = null;
      setReady(false);
    };
  }, [graph, onSelect, byId, reduce, categories]);

  // Selection: trace everything the skill needs first and everything it opens up.
  useEffect(() => {
    const cy = cyRef.current;
    if (!cy || !ready) return;
    cy.batch(() => {
      cy.elements().removeClass("lit").removeClass("faded");
      (cy.nodes(":selected") as unknown as CyElements & { unselect?: () => void }).unselect?.();
      if (selected === null) return;
      const node = cy.getElementById(String(selected));
      if (!node.length) return;
      (node as unknown as { select: () => void }).select();
      const path = node.predecessors().union(node.successors()).union(node);
      cy.elements().addClass("faded");
      path.removeClass("faded").addClass("lit");
    });
    if (selected !== null) {
      const node = cy.getElementById(String(selected));
      if (node.length) cy.animate({ center: { eles: node }, zoom: Math.max(cy.zoom(), 1.1), duration: reduce ? 0 : 450, easing: "ease-out-cubic" });
    }
  }, [selected, ready, reduce]);

  // Filters: category, my claims and search all dim what does not match.
  useEffect(() => {
    const cy = cyRef.current;
    if (!cy || !ready) return;
    const text = query.trim().toLowerCase();
    cy.batch(() => {
      cy.elements().removeClass("hidden-by-filter").removeClass("match");
      cy.nodes().forEach((n) => {
        const data = byId.get(n.id());
        if (!data) return;
        const hidden = (category && data.category !== category) || (mineOnly && !data.claimId);
        if (hidden) n.addClass("hidden-by-filter");
        if (text && data.name.toLowerCase().includes(text)) n.addClass("match");
      });
    });
  }, [query, category, mineOnly, ready, byId]);

  // Layout changes animate between positions.
  useEffect(() => {
    const cy = cyRef.current;
    if (!cy || !ready) return;
    cy.layout(layoutOptions(layout, !reduce)).run();
  }, [layout, ready, reduce]);

  const findFirst = () => {
    const text = query.trim().toLowerCase();
    const hit = graph.nodes.find((n) => n.name.toLowerCase().includes(text));
    if (text && hit) onSelect(hit.id);
  };

  const zoomBy = (factor: number) => {
    const cy = cyRef.current;
    if (!cy) return;
    cy.animate({
      zoom: { level: Math.min(2.5, Math.max(0.3, cy.zoom() * factor)), renderedPosition: { x: cy.width() / 2, y: cy.height() / 2 } },
      duration: reduce ? 0 : 200,
    });
  };

  if (failed) return <p className="p-4 text-muted">The drawing could not load. The full list is below.</p>;
  return (
    <div>
      <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-2.5">
        <form className="relative" role="search" onSubmit={(e) => { e.preventDefault(); findFirst(); }}>
          <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-faint" />
          <label htmlFor="graph-search" className="sr-only">Find a skill</label>
          <input
            id="graph-search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Find a skill"
            list="graph-skill-names"
            className="h-8 w-44 rounded-sm border border-line-strong bg-surface pr-2 pl-8 text-base outline-none focus:border-accent"
          />
          <datalist id="graph-skill-names">
            {graph.nodes.map((n) => <option key={n.id} value={n.name} />)}
          </datalist>
        </form>
        <label htmlFor="graph-category" className="sr-only">Category</label>
        <select
          id="graph-category"
          value={category ?? ""}
          onChange={(e) => setCategory(e.target.value || null)}
          className="h-8 rounded-sm border border-line-strong bg-surface px-2 text-base"
        >
          <option value="">All categories</option>
          {categories.map((c) => <option key={c} value={c}>{sentence(c)}</option>)}
        </select>
        {student && (
          <button
            type="button"
            aria-pressed={mineOnly}
            onClick={() => setMineOnly((m) => !m)}
            className={cx("h-8 rounded-sm border px-2.5 text-base", mineOnly ? "border-accent bg-accent-soft text-ink" : "border-line-strong text-muted hover:text-ink")}
          >
            My claims only
          </button>
        )}
        <div role="group" aria-label="Layout" className="flex overflow-hidden rounded-sm border border-line-strong">
          {(["prerequisites", "categories"] as const).map((l) => (
            <button
              key={l}
              type="button"
              aria-pressed={layout === l}
              onClick={() => setLayout(l)}
              className={cx("h-8 px-2.5 text-base", layout === l ? "bg-surface-2 font-medium text-ink" : "text-muted hover:text-ink")}
            >
              {l === "prerequisites" ? "Learning order" : "By category"}
            </button>
          ))}
        </div>
        <div className="ml-auto flex gap-1">
          <IconButton label="Zoom in" onClick={() => zoomBy(1.25)}><Plus /></IconButton>
          <IconButton label="Zoom out" onClick={() => zoomBy(0.8)}><Minus /></IconButton>
          <IconButton label="Fit the whole graph" onClick={() => { onSelect(null); cyRef.current?.fit(undefined, 30); }}><Maximize2 /></IconButton>
        </div>
      </div>
      <div className="relative">
        <div
          ref={container}
          role="img"
          aria-label="Skill graph drawing. The same skills and links are listed below."
          className="h-[min(40rem,70dvh)] w-full bg-canvas"
          style={{
            backgroundImage: "radial-gradient(var(--sp-line) 1px, transparent 1px)",
            backgroundSize: "18px 18px",
          }}
        />
        {hover && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-[calc(100%+14px)] rounded-sm border border-line bg-surface px-2.5 py-1.5 text-sm shadow-overlay"
            style={{ left: hover.x, top: hover.y }}
          >
            <span className="block font-medium">{hover.node.name}</span>
            <span className="text-muted">{sentence(hover.node.category)} · {NODE_STATE_TEXT[stateKey(hover.node)]}</span>
          </div>
        )}
        <p className="pointer-events-none absolute bottom-2 left-3 text-xs text-muted">Scroll to zoom · drag to move · click a skill to trace its path</p>
      </div>
    </div>
  );
}

function IconButton({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactElement }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className="grid size-8 place-items-center rounded-sm border border-line-strong text-muted hover:bg-surface-2 hover:text-ink [&>svg]:size-4"
    >
      {children}
    </button>
  );
}

/** Details of the skill picked in the drawing. */
function SelectedSkill({ graph, id, student }: { graph: SkillGraph; id: number | null; student: boolean }) {
  const node = graph.nodes.find((n) => n.id === id);
  if (!node) {
    return (
      <Panel title="Selected skill">
        <EmptyState title="Pick a skill in the map" className="px-0 py-2">
          Its state, what it builds on and what builds on it appear here. Scroll to zoom; drag to move.
        </EmptyState>
      </Panel>
    );
  }
  const name = (nid: number) => graph.nodes.find((n) => n.id === nid)?.name ?? "";
  const buildsOn = graph.edges.filter((e) => e.type === "PREREQUISITE" && e.to === node.id).map((e) => name(e.from));
  const leadsTo = graph.edges.filter((e) => e.type === "PREREQUISITE" && e.from === node.id).map((e) => name(e.to));
  const key = stateKey(node);
  return (
    <Panel title={node.name} description={sentence(node.category)}>
      <dl className="space-y-3 text-base">
        <div>
          <dt className="text-sm text-muted">Your evidence</dt>
          <dd className="mt-0.5"><Tag tone={STATE_TONE[key]}>{NODE_STATE_TEXT[key]}</Tag></dd>
        </div>
        {node.claimedLevel && (
          <div>
            <dt className="text-sm text-muted">Claimed level</dt>
            <dd>{levelLabel(node.claimedLevel)}</dd>
          </div>
        )}
        <div>
          <dt className="text-sm text-muted">Builds on</dt>
          <dd>{buildsOn.length ? buildsOn.join(", ") : "Nothing"}</dd>
        </div>
        <div>
          <dt className="text-sm text-muted">Leads to</dt>
          <dd>{leadsTo.length ? leadsTo.join(", ") : "Nothing"}</dd>
        </div>
      </dl>
      {student && (
        <div className="mt-4">
          {node.claimId ? (
            <ButtonLink to={`/app/claims/${node.claimId}`} size="sm" className="w-full">Open the claim</ButtonLink>
          ) : (
            <ButtonLink to="/app/claims" size="sm" variant="secondary" className="w-full">Claim this skill</ButtonLink>
          )}
        </div>
      )}
    </Panel>
  );
}

/** The text equivalent: each skill, its state, and the skills it needs first. */
function SkillList({ graph }: { graph: SkillGraph }) {
  const byId = useMemo(() => new Map(graph.nodes.map((n) => [n.id, n])), [graph]);
  const needs = useMemo(() => {
    const out = new Map<number, string[]>();
    graph.edges
      .filter((e) => e.type === "PREREQUISITE")
      .forEach((e) => out.set(e.to, [...(out.get(e.to) ?? []), byId.get(e.from)?.name ?? ""]));
    return out;
  }, [graph, byId]);
  const categories = useMemo(() => [...new Set(graph.nodes.map((n) => n.category))].sort(), [graph]);

  return (
    <Panel title="All skills" description="The same information as the drawing, as a list.">
      <div className="grid gap-x-8 gap-y-6 sm:grid-cols-2 lg:grid-cols-3">
        {categories.map((category) => (
          <div key={category}>
            <h3 className="border-b border-line pb-1 text-base font-semibold">{sentence(category)}</h3>
            <ul className="mt-2 space-y-2 text-base">
              {graph.nodes
                .filter((n) => n.category === category)
                .sort((a, b) => a.name.localeCompare(b.name))
                .map((n) => (
                  <li key={n.id}>
                    <span className="flex flex-wrap items-center gap-2">
                      {n.claimId ? (
                        <Link to={`/app/claims/${n.claimId}`} className="sp-link font-medium">{n.name}</Link>
                      ) : (
                        <span className="font-medium">{n.name}</span>
                      )}
                      {n.state && <Tag tone={STATE_TONE[n.state]}>{NODE_STATE_TEXT[n.state]}</Tag>}
                    </span>
                    {needs.get(n.id) && <span className="block text-sm text-muted">Builds on {needs.get(n.id)!.join(", ")}</span>}
                  </li>
                ))}
            </ul>
          </div>
        ))}
      </div>
    </Panel>
  );
}
