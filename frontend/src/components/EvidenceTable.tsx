import { ExternalLink, FileCode2, FileText } from "lucide-react";
import { DataTable, EmptyState, EvidenceLadder, type Column } from "../design";
import type { EvidenceView } from "../lib/intake";

function lines(item: EvidenceView) {
  if (item.lineStart === null) return null;
  return item.lineEnd && item.lineEnd !== item.lineStart ? `${item.lineStart}–${item.lineEnd}` : `${item.lineStart}`;
}

/**
 * FR-CC-3: each piece of evidence, code location first, with an anchor (#evidence-ID) the
 * EvidenceCard links to. Sits inside a Panel (no frame of its own).
 */
export function EvidenceTable({ items, analysed }: { items: EvidenceView[]; analysed: boolean }) {
  const columns: Column<EvidenceView>[] = [
    {
      key: "where",
      header: "Where",
      render: (e) => {
        const Icon = e.type === "CODE" || e.type === "MANIFEST" ? FileCode2 : FileText;
        const l = lines(e);
        const label = (
          <>
            <span className="break-all">{e.filePath}</span>
            {l && <span className="text-muted">:{l}</span>}
          </>
        );
        return (
          <span id={`evidence-${e.id}`} className="flex scroll-mt-24 items-start gap-2">
            <Icon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-faint" strokeWidth={1.75} />
            <span className="min-w-0">
              {e.url ? (
                <a href={e.url} target="_blank" rel="noreferrer" className="group inline font-mono text-sm text-accent hover:underline">
                  {label}
                  <ExternalLink aria-hidden="true" className="ml-1 inline size-3 align-baseline opacity-60" />
                </a>
              ) : (
                <span className="font-mono text-sm">{label}</span>
              )}
              <span className="block text-sm text-muted">{e.source}</span>
            </span>
          </span>
        );
      },
    },
    { key: "level", header: "Level", render: (e) => <EvidenceLadder size="sm" level={e.level} /> },
    { key: "rule", header: "Rule", render: (e) => <span className="font-mono text-sm text-muted">{e.ruleId}</span> },
    {
      key: "authorship",
      header: "Your share of the file",
      align: "right",
      render: (e) =>
        e.authoredShare === null ? (
          <span className="text-faint">–</span>
        ) : (
          <span className="flex flex-col items-end gap-0.5">
            <span className="font-mono">{Math.round(e.authoredShare * 100)}%</span>
            {e.belowAuthorshipThreshold && (
              <span className="max-w-48 text-right text-xs text-muted">Mostly written by others; not used for viva questions</span>
            )}
          </span>
        ),
    },
  ];

  return (
    <DataTable
      caption="Evidence"
      framed={false}
      columns={columns}
      rows={items}
      rowKey={(e) => e.id}
      empty={
        <EmptyState title={analysed ? "No evidence found yet" : "Not checked yet"} className="items-center text-center">
          {analysed
            ? "No evidence found yet in the selected sources. Add a repository or document, then run ClaimCheck again."
            : "Run ClaimCheck to look for evidence."}
        </EmptyState>
      }
    />
  );
}
