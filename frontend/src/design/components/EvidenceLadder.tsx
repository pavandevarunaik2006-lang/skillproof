import { cx } from "../cx";

/** The PRD evidence ladder, 0 to 5. */
export const LADDER_STEPS: Record<number, string> = {
  0: "Claim only",
  1: "Mentioned",
  2: "Used in your code",
  3: "Used non-trivially",
  4: "Explained",
  5: "Modified under test",
};

/**
 * Six steps from "claim only" to "modified under test". Filled steps show how far the evidence
 * reaches; the label names the highest step. `level` null means not checked yet.
 */
export function EvidenceLadder({ level, showLabel = true, size = "md", className }: {
  level: number | null;
  showLabel?: boolean;
  size?: "sm" | "md";
  className?: string;
}) {
  const reached = level ?? -1;
  const label = level === null ? "Not checked yet" : `Ladder ${level} · ${LADDER_STEPS[level]}`;
  return (
    <span className={cx("inline-flex items-center gap-2", className)}>
      <span
        role="img"
        aria-label={level === null ? "Evidence ladder: not checked yet" : `Evidence ladder ${level} of 5: ${LADDER_STEPS[level]}`}
        className="inline-flex items-end gap-0.5"
      >
        {[0, 1, 2, 3, 4, 5].map((step) => (
          <span
            key={step}
            className={cx(
              "rounded-[1px]",
              size === "sm" ? "w-1" : "w-1.5",
              step <= reached ? "bg-accent" : "bg-line-strong/70",
            )}
            style={{ height: `${(size === "sm" ? 5 : 7) + step * (size === "sm" ? 1.5 : 2)}px` }}
          />
        ))}
      </span>
      {showLabel && <span className={cx("whitespace-nowrap text-muted", size === "sm" ? "text-xs" : "text-sm")} aria-hidden="true">{label}</span>}
    </span>
  );
}
