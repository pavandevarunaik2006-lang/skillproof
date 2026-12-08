import { Badge, DataTable, type Column } from "../design";
import { EVIDENCE_LEVELS, type EvidenceView } from "../lib/intake";

function location(item: EvidenceView) {
  if (item.lineStart === null) return item.filePath;
  const lines = item.lineEnd && item.lineEnd !== item.lineStart ? `${item.lineStart}–${item.lineEnd}` : `${item.lineStart}`;
  return `${item.filePath}:${lines}`;
}

/** FR-CC-3: each piece of evidence, with an anchor (#evidence-ID) the EvidenceCard links to. */
export function EvidenceTable({ items, analysed }: { items: EvidenceView[]; analysed: boolean }) {
  const columns: Column<EvidenceView>[] = [
    {
      key: "level",
      header: "Level",
      render: (e) => <Badge tone={e.level >= 2 ? "accent" : "neutral"}>{e.level} · {EVIDENCE_LEVELS[e.level]}</Badge>,
    },
    { key: "source", header: "Source", render: (e) => e.source },
    {
      key: "where",
      header: "Where",
      render: (e) => (
        <span id={`evidence-${e.id}`} className="scroll-mt-24">
          {e.url ? (
            <a href={e.url} target="_blank" rel="noreferrer" className="font-mono text-xs break-all text-accent underline-offset-4 hover:underline">
              {location(e)}
            </a>
          ) : (
            <span className="font-mono text-xs break-all">{location(e)}</span>
          )}
        </span>
      ),
    },
    { key: "rule", header: "Rule", render: (e) => <span className="font-mono text-xs">{e.ruleId}</span> },
    {
      key: "authorship",
      header: "Your share of the file",
      render: (e) =>
        e.authoredShare === null ? (
          "–"
        ) : (
          <span className="flex flex-col gap-1">
            {Math.round(e.authoredShare * 100)}%
            {e.belowAuthorshipThreshold && <span className="text-xs text-muted">Mostly written by others; not used for viva questions</span>}
          </span>
        ),
    },
  ];

  return (
    <DataTable
      caption="Evidence"
      columns={columns}
      rows={items}
      rowKey={(e) => e.id}
      empty={analysed ? "No evidence found yet in the selected sources. Add a repository or document, then run ClaimCheck again." : "Run ClaimCheck to look for evidence."}
    />
  );
}
