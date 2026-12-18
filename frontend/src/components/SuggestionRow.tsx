import { Award, GitBranch, Layers, MessageSquareText, Search, Sprout, TrendingUp, type LucideIcon } from "lucide-react";
import { ButtonLink, cx } from "../design";
import type { Suggestion, SuggestionKind } from "../lib/grow";

const KIND: Record<SuggestionKind, { icon: LucideIcon; label: string }> = {
  check: { icon: Search, label: "Check" },
  viva: { icon: MessageSquareText, label: "Viva" },
  evidence: { icon: GitBranch, label: "Evidence" },
  depth: { icon: Layers, label: "Go deeper" },
  strengthen: { icon: TrendingUp, label: "Strengthen" },
  share: { icon: Award, label: "Share" },
  next: { icon: Sprout, label: "Learn next" },
};

/** One suggestion: what to do, why, and a link to where it is done. */
export function SuggestionRow({ suggestion: s, compact }: { suggestion: Suggestion; compact?: boolean }) {
  const kind = KIND[s.kind];
  return (
    <li className={cx("flex items-start gap-3 px-4", compact ? "py-3" : "py-4")}>
      <span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-sm border border-line bg-surface-2 text-muted">
        <kind.icon className="size-4" strokeWidth={1.75} />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-2 sm:flex-row sm:items-start sm:gap-4">
        <div className="min-w-0 flex-1">
          <p className="font-medium text-ink">{s.title}</p>
          {!compact && <p className="mt-0.5 max-w-2xl text-base text-muted">{s.detail}</p>}
          <p className="sr-only">{kind.label}</p>
        </div>
        <ButtonLink to={s.action.to} size="sm" variant="secondary" className="shrink-0 self-start">
          {s.action.label}
        </ButtonLink>
      </div>
    </li>
  );
}
