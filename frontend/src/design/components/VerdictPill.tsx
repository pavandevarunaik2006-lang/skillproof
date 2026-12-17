import { CircleCheck, CircleDashed, CircleMinus, Clock } from "lucide-react";
import { Tag } from "./Tag";

export type VerdictState = "SUPPORTED" | "WEAK" | "INSUFFICIENT" | "UNDER_REVIEW";

/**
 * Labels describe evidence, never intent (NFR-6). There is deliberately no "false" or
 * "failed" state: INSUFFICIENT means "not enough evidence found".
 */
const verdicts: Record<VerdictState, { label: string; tone: "supported" | "weak" | "insufficient" | "accent"; Icon: typeof CircleCheck }> = {
  SUPPORTED: { label: "Supported", tone: "supported", Icon: CircleCheck },
  WEAK: { label: "Weak evidence", tone: "weak", Icon: CircleMinus },
  INSUFFICIENT: { label: "Insufficient evidence", tone: "insufficient", Icon: CircleDashed },
  UNDER_REVIEW: { label: "Under review", tone: "accent", Icon: Clock },
};

export function verdictLabel(state: VerdictState): string {
  return verdicts[state].label;
}

export function VerdictPill({ state, className }: { state: VerdictState; className?: string }) {
  const v = verdicts[state];
  return (
    <Tag tone={v.tone} icon={<v.Icon aria-hidden="true" strokeWidth={2.25} />} className={className}>
      {v.label}
    </Tag>
  );
}
