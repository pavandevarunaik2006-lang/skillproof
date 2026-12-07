import { Badge } from "./Badge";

export type VerdictState = "SUPPORTED" | "WEAK" | "INSUFFICIENT" | "UNDER_REVIEW";

/**
 * Labels describe evidence, never intent (NFR-6). There is deliberately no "false" or
 * "failed" state: INSUFFICIENT means "not enough evidence found".
 */
const verdicts: Record<VerdictState, { label: string; tone: "supported" | "weak" | "insufficient" | "accent"; icon: string }> = {
  SUPPORTED: { label: "Supported", tone: "supported", icon: "M3 8.5l3 3 7-7" },
  WEAK: { label: "Weak evidence", tone: "weak", icon: "M3 8h10" },
  INSUFFICIENT: { label: "Insufficient evidence", tone: "insufficient", icon: "M8 4v5M8 11.5v.5" },
  UNDER_REVIEW: { label: "Under review", tone: "accent", icon: "M8 3.5v4.5l3 2" },
};

export function verdictLabel(state: VerdictState): string {
  return verdicts[state].label;
}

export function VerdictPill({ state }: { state: VerdictState }) {
  const v = verdicts[state];
  return (
    <Badge tone={v.tone}>
      <svg aria-hidden="true" viewBox="0 0 16 16" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d={v.icon} />
      </svg>
      {v.label}
    </Badge>
  );
}
