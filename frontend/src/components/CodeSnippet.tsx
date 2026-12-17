import { cx } from "../design";

/**
 * Read-only code with line numbers. Lines the question is about are marked with a tinted
 * background and a left rule, and named in text for screen readers. No motion.
 */
export function CodeSnippet({
  code,
  firstLine,
  highlight,
  filePath,
  tall = false,
}: {
  code: string;
  firstLine: number;
  highlight?: [number, number];
  filePath: string;
  /** Use most of the viewport height (CodeViva, where the code is the main thing on screen). */
  tall?: boolean;
}) {
  const lines = code.split("\n");
  const marked = (n: number) => highlight && n >= highlight[0] && n <= highlight[1];
  const label = highlight
    ? `${filePath}, lines ${firstLine} to ${firstLine + lines.length - 1}; the question is about lines ${highlight[0]} to ${highlight[1]}`
    : `${filePath}, lines ${firstLine} to ${firstLine + lines.length - 1}`;

  return (
    <figure className="overflow-hidden rounded-sm border border-line bg-surface">
      <figcaption className="border-b border-line bg-surface-2 px-4 py-2 font-mono text-xs text-muted">{filePath}</figcaption>
      <pre aria-label={label} tabIndex={0} className={cx("overflow-auto py-2 font-mono text-sm leading-6", tall ? "max-h-[calc(100dvh-14rem)]" : "max-h-96")}>
        <code>
          {lines.map((line, i) => {
            const n = firstLine + i;
            return (
              <span
                key={n}
                className={cx(
                  "flex border-l-2 pr-4",
                  marked(n)
                    ? "border-highlight bg-[color-mix(in_srgb,var(--sp-highlight)_45%,transparent)]"
                    : "border-transparent",
                )}
              >
                <span aria-hidden="true" className="w-12 shrink-0 pr-3 text-right text-faint select-none">
                  {n}
                </span>
                <span className="whitespace-pre text-ink">{line || " "}</span>
              </span>
            );
          })}
        </code>
      </pre>
    </figure>
  );
}
