import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router";
import { AppLayout, errorText } from "../../components/AppLayout";
import { ButtonLink, EmptyState, ErrorNote, Loading, Panel, Tag, type Tone } from "../../design";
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
      intro="Every skill SkillProof checks, with arrows from a skill to the skills that build on it. Your claimed skills are coloured by what your evidence shows."
    >
      {graph.isLoading && <Loading label="Loading the graph…" />}
      {graph.error && <ErrorNote message={errorText(graph.error)} />}
      {graph.data && (
        <>
          <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_18rem]">
            <Panel title="Map" description={student ? <Legend graph={graph.data} /> : "Arrows point from a skill to the skills that build on it."} flush>
              <GraphCanvas graph={graph.data} onSelect={setSelected} />
            </Panel>
            <SelectedSkill graph={graph.data} id={selected} student={student} />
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

function GraphCanvas({ graph, onSelect }: { graph: SkillGraph; onSelect: (id: number | null) => void }) {
  const container = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let destroyed = false;
    let instance: { destroy: () => void } | null = null;
    import("cytoscape")
      .then(({ default: cytoscape }) => {
        if (destroyed || !container.current) return;
        const cy = cytoscape({
          container: container.current,
          elements: [
            ...graph.nodes.map((n) => ({
              data: { id: String(n.id), label: n.name, state: stateKey(n), claimId: n.claimId },
            })),
            ...graph.edges.map((e) => ({
              data: { id: `${e.from}-${e.to}`, source: String(e.from), target: String(e.to), type: e.type },
            })),
          ],
          layout: { name: "breadthfirst", directed: true, spacingFactor: 1.5, animate: false },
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
                // Labels hide when zoomed far out and return on zoom; the list below has every name.
                "min-zoomed-font-size": 6,
                width: 16,
                height: 16,
                "border-width": 1,
                "border-color": token("--sp-line-strong"),
                "background-color": (node: { data: (key: string) => string }) => token(STATE_TOKEN[node.data("state")]),
              },
            },
            {
              selector: "node:selected",
              style: { "border-width": 3, "border-color": token("--sp-ink"), "font-weight": "bold" },
            },
            {
              selector: "edge",
              style: {
                width: 1,
                "line-color": token("--sp-ink-faint"),
                "target-arrow-color": token("--sp-ink-faint"),
                "target-arrow-shape": "triangle",
                "curve-style": "bezier",
                opacity: 0.5,
              },
            },
            { selector: 'edge[type = "RELATED"]', style: { "line-style": "dashed", "target-arrow-shape": "none" } },
          ],
          minZoom: 0.3,
          maxZoom: 2.5,
          boxSelectionEnabled: false,
        });
        cy.on("tap", "node", (event) => onSelect(Number(event.target.id())));
        cy.on("tap", (event) => {
          if (event.target === cy) onSelect(null);
        });
        instance = cy;
      })
      .catch(() => setFailed(true));
    return () => {
      destroyed = true;
      instance?.destroy();
    };
  }, [graph, onSelect]);

  if (failed) return <p className="p-4 text-muted">The drawing could not load. The full list is below.</p>;
  return (
    <div
      ref={container}
      role="img"
      aria-label="Skill graph drawing. The same skills and links are listed below."
      className="h-[min(40rem,70dvh)] w-full bg-canvas"
    />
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
