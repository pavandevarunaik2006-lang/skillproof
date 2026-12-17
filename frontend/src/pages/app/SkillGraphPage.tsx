import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router";
import { AppLayout, Section, errorText } from "../../components/AppLayout";
import { Badge } from "../../design";
import { useAuth } from "../../lib/auth";
import { NODE_STATE_TEXT, useSkillGraph, type GraphNode, type SkillGraph } from "../../lib/m4";

/** Token per node state; read at runtime so the graph follows the light and dark themes. */
const STATE_TOKEN: Record<string, string> = {
  SUPPORTED: "--sp-supported",
  WEAK: "--sp-weak",
  INSUFFICIENT: "--sp-insufficient",
  NOT_ASSESSED: "--sp-cyan",
  NONE: "--sp-surface-2",
};

function token(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

const stateKey = (node: GraphNode) => node.state ?? "NONE";

/**
 * FR-SG-1: the 50 catalogue skills and their prerequisite links, coloured by the state each
 * claimed skill's EvidenceCard shows. A calm app screen: the layout is computed once, with no
 * animation; the list below the graph carries the same content in text.
 */
export default function SkillGraphPage() {
  const graph = useSkillGraph();
  const { me } = useAuth();
  const student = me?.user.role === "STUDENT";

  return (
    <AppLayout
      title="Skill graph"
      intro="Every skill SkillProof checks, with arrows from a skill to the skills that build on it. Your claimed skills are coloured by what your evidence shows."
    >
      {graph.isLoading && <p className="text-muted">Loading the graph…</p>}
      {graph.error && <p className="text-danger">{errorText(graph.error)}</p>}
      {graph.data && (
        <>
          <Legend graph={graph.data} student={student} />
          <GraphCanvas graph={graph.data} />
          <SkillList graph={graph.data} />
        </>
      )}
    </AppLayout>
  );
}

function Legend({ graph, student }: { graph: SkillGraph; student: boolean }) {
  const counts = useMemo(() => {
    const out: Record<string, number> = {};
    graph.nodes.forEach((n) => (out[stateKey(n)] = (out[stateKey(n)] ?? 0) + 1));
    return out;
  }, [graph]);
  if (!student) return null;
  return (
    <ul aria-label="Legend" className="flex flex-wrap gap-3 text-sm">
      {Object.keys(STATE_TOKEN).map((key) => (
        <li key={key} className="flex items-center gap-2">
          <span aria-hidden="true" className="inline-block size-3 rounded-full border border-glass-border" style={{ background: `var(${STATE_TOKEN[key]})` }} />
          {NODE_STATE_TEXT[key]} ({counts[key] ?? 0})
        </li>
      ))}
    </ul>
  );
}

function GraphCanvas({ graph }: { graph: SkillGraph }) {
  const container = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();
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
                color: token("--sp-text"),
                "text-valign": "bottom",
                "text-margin-y": 3,
                "text-wrap": "wrap",
                "text-max-width": "70px",
                // Labels hide when zoomed far out and return on zoom; the list below has every name.
                "min-zoomed-font-size": 6,
                width: 16,
                height: 16,
                "border-width": 1,
                "border-color": token("--sp-glass-border"),
                "background-color": (node: { data: (key: string) => string }) => token(STATE_TOKEN[node.data("state")]),
              },
            },
            {
              selector: "edge",
              style: {
                width: 1,
                "line-color": token("--sp-text-faint"),
                "target-arrow-color": token("--sp-text-faint"),
                "target-arrow-shape": "triangle",
                "curve-style": "bezier",
                opacity: 0.6,
              },
            },
            { selector: 'edge[type = "RELATED"]', style: { "line-style": "dashed", "target-arrow-shape": "none" } },
          ],
          minZoom: 0.3,
          maxZoom: 2.5,
          boxSelectionEnabled: false,
        });
        cy.on("tap", "node", (event) => {
          const claimId = event.target.data("claimId");
          if (claimId) navigate(`/app/claims/${claimId}`);
        });
        instance = cy;
      })
      .catch(() => setFailed(true));
    return () => {
      destroyed = true;
      instance?.destroy();
    };
  }, [graph, navigate]);

  if (failed) return <p className="text-muted">The drawing could not load. The full list is below.</p>;
  return (
    <div
      ref={container}
      role="img"
      aria-label="Skill graph drawing. The same skills and links are listed below."
      className="h-[36rem] w-full rounded-lg border border-glass-border bg-surface"
    />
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
    <Section title="All skills" description="The same information as the drawing, as a list.">
      <div className="grid gap-6 sm:grid-cols-2">
        {categories.map((category) => (
          <div key={category}>
            <h3 className="text-sm font-bold uppercase tracking-wide text-muted">{category}</h3>
            <ul className="mt-2 space-y-2 text-sm">
              {graph.nodes
                .filter((n) => n.category === category)
                .sort((a, b) => a.name.localeCompare(b.name))
                .map((n) => (
                  <li key={n.id}>
                    {n.claimId ? <Link to={`/app/claims/${n.claimId}`} className="font-medium underline">{n.name}</Link> : <span className="font-medium">{n.name}</span>}
                    {n.state && <Badge className="ml-2">{NODE_STATE_TEXT[n.state]}</Badge>}
                    {needs.get(n.id) && <span className="block text-faint">Builds on {needs.get(n.id)!.join(", ")}</span>}
                  </li>
                ))}
            </ul>
          </div>
        ))}
      </div>
    </Section>
  );
}
