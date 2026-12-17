import type { ComponentPropsWithoutRef, ReactNode } from "react";
import { useId } from "react";
import { cx } from "../cx";

/** A plain bordered surface. */
export function Card({ className, ...rest }: ComponentPropsWithoutRef<"div">) {
  return <div className={cx("rounded-md border border-line bg-surface", className)} {...rest} />;
}

/**
 * A titled region of a page: a header row (title, description, actions) over a body. The title
 * names the region for screen readers. `flush` removes body padding for tables and lists that
 * run edge to edge.
 */
export function Panel({ title, description, actions, flush = false, className, children, id }: {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  flush?: boolean;
  className?: string;
  children?: ReactNode;
  id?: string;
}) {
  const titleId = useId();
  return (
    <section id={id} aria-labelledby={titleId} className={cx("rounded-md border border-line bg-surface", className)}>
      <header className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3 border-b border-line px-4 py-3">
        <div className="min-w-0">
          <h2 id={titleId} className="text-md font-semibold">{title}</h2>
          {description && <div className="mt-0.5 max-w-prose text-sm text-muted">{description}</div>}
        </div>
        {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
      </header>
      {children !== undefined && <div className={flush ? "" : "p-4"}>{children}</div>}
    </section>
  );
}

/** Label and value pairs, for facts about a record. */
export function Facts({ items, className }: { items: { term: ReactNode; value: ReactNode }[]; className?: string }) {
  return (
    <dl className={cx("grid gap-x-6 gap-y-3 sm:grid-cols-2", className)}>
      {items.map((item, i) => (
        <div key={i} className="min-w-0">
          <dt className="text-sm text-muted">{item.term}</dt>
          <dd className="mt-0.5 font-medium">{item.value}</dd>
        </div>
      ))}
    </dl>
  );
}
