import type { ReactNode } from "react";
import { cx } from "../cx";

export interface Column<Row> {
  key: string;
  header: string;
  render: (row: Row) => ReactNode;
  align?: "left" | "right";
  /** Tailwind width class, such as "w-32". */
  width?: string;
}

interface DataTableProps<Row> {
  caption: string;
  /** Show the caption as a heading above the table; otherwise it is for screen readers only. */
  showCaption?: boolean;
  columns: Column<Row>[];
  rows: Row[];
  rowKey: (row: Row) => string | number;
  empty?: ReactNode;
  /** Draw its own border; off when the table sits inside a Panel. */
  framed?: boolean;
}

/** Dense, real <table> markup with a caption; numbers right-aligned in tabular figures. */
export function DataTable<Row>({ caption, showCaption = false, columns, rows, rowKey, empty = "Nothing here yet.", framed = true }: DataTableProps<Row>) {
  return (
    <div className={cx("overflow-x-auto", framed && "rounded-md border border-line bg-surface")}>
      <table className="w-full border-collapse text-left text-base">
        <caption className={showCaption ? "px-4 pt-3 pb-1 text-left text-md font-semibold" : "sr-only"}>{caption}</caption>
        <thead>
          <tr className="border-b border-line">
            {columns.map((c) => (
              <th
                key={c.key}
                scope="col"
                className={cx("h-9 px-4 text-sm font-medium whitespace-nowrap text-muted", c.align === "right" && "text-right", c.width)}
              >
                {c.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td colSpan={columns.length} className="px-4 py-10 text-center text-muted">
                {empty}
              </td>
            </tr>
          ) : (
            rows.map((row) => (
              <tr key={rowKey(row)} className="border-b border-line last:border-0 hover:bg-surface-2/60">
                {columns.map((c) => (
                  <td key={c.key} className={cx("px-4 py-2.5 align-middle", c.align === "right" && "text-right tabular")}>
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
