import type { ReactNode } from "react";
import { cx } from "../cx";

/** What to do when there is nothing here yet: one sentence and at most one or two actions. */
export function EmptyState({ title, children, actions, icon, className }: {
  title: string;
  children?: ReactNode;
  actions?: ReactNode;
  icon?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cx("flex flex-col items-start gap-2 px-4 py-8", className)}>
      {icon && <div className="text-faint [&_svg]:size-5">{icon}</div>}
      <p className="font-medium">{title}</p>
      {children && <div className="max-w-prose text-sm text-muted">{children}</div>}
      {actions && <div className="mt-2 flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

/** Loading placeholder lines; the label is read out instead of the bars. */
export function Loading({ label = "Loading…", lines = 3, className }: { label?: string; lines?: number; className?: string }) {
  return (
    <div role="status" className={cx("space-y-2.5 py-2", className)}>
      <span className="sr-only">{label}</span>
      {Array.from({ length: lines }, (_, i) => (
        <div
          key={i}
          aria-hidden="true"
          className="h-3 animate-pulse rounded-xs bg-surface-2"
          style={{ width: `${[92, 76, 84, 60][i % 4]}%` }}
        />
      ))}
    </div>
  );
}

/** A short notice inside a page: information, or something waiting on the user. */
export function Notice({ tone = "neutral", icon, children, className }: {
  tone?: "neutral" | "accent" | "weak";
  icon?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  const tones = {
    neutral: "border-line bg-surface-2 text-ink",
    accent: "border-transparent bg-accent-soft text-ink",
    weak: "border-transparent bg-weak-soft text-ink",
  };
  return (
    <div role="note" className={cx("flex items-start gap-2.5 rounded-sm border px-3 py-2.5 text-sm", tones[tone], className)}>
      {icon && <span className="mt-px text-muted [&_svg]:size-4">{icon}</span>}
      <div className="min-w-0">{children}</div>
    </div>
  );
}
