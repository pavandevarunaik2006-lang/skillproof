import type { ReactNode } from "react";
import { cx } from "../cx";

export interface Column<Row> {
  key: string;
  header: string;
  render: (row: Row) => ReactNode;
  align?: "left" | "right";
}

interface DataTableProps<Row> {
  caption: string;
  columns: Column<Row>[];
  rows: Row[];
  rowKey: (row: Row) => string | number;
  empty?: string;
}

/** Plain, fast table for faculty screens: real <table> markup, a caption, no motion. */
export function DataTable<Row>({ caption, columns, rows, rowKey, empty = "Nothing here yet." }: DataTableProps<Row>) {
  return (
    <div className="overflow-x-auto rounded-lg border border-glass-border bg-surface">
      <table className="w-full border-collapse text-left text-sm">
        <caption className="px-4 pt-4 pb-2 text-left font-display text-base font-medium text-text">{caption}</caption>
        <thead>
          <tr className="border-b border-glass-border text-xs tracking-wide text-muted uppercase">
            {columns.map((c) => (
              <th key={c.key} scope="col" className={cx("px-4 py-3 font-medium", c.align === "right" && "text-right")}>
                {c.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td colSpan={columns.length} className="px-4 py-8 text-center text-muted">
                {empty}
              </td>
            </tr>
          ) : (
            rows.map((row) => (
              <tr key={rowKey(row)} className="border-b border-glass-border/60 last:border-0 hover:bg-surface-2/50">
                {columns.map((c) => (
                  <td key={c.key} className={cx("px-4 py-3 text-text", c.align === "right" && "text-right tabular-nums")}>
                    {c.render(row)}
                  </td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}
