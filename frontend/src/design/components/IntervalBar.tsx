import { cx } from "../cx";

interface IntervalBarProps {
  /** Point estimate, 0..1 */
  point: number;
  /** 90% interval bounds, 0..1 */
  low: number;
  high: number;
  /** Threshold for the claimed level (rule R2), 0..1 */
  threshold?: number;
  className?: string;
}

const pct = (v: number) => `${Math.min(1, Math.max(0, v)) * 100}%`;
const fmt = (v: number) => v.toFixed(2);

/** EvidenceCard interval: a band for the 90% interval, a dot for the estimate, a tick for the threshold. */
export function IntervalBar({ point, low, high, threshold, className }: IntervalBarProps) {
  const label =
    `Estimate ${fmt(point)}, 90% interval ${fmt(low)} to ${fmt(high)}` +
    (threshold !== undefined ? `, threshold ${fmt(threshold)}` : "");

  return (
    <figure className={cx("w-full", className)}>
      <div role="img" aria-label={label} className="relative h-8">
        <div className="absolute inset-x-0 top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-surface-2" />
        <div
          className="absolute top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-[linear-gradient(90deg,var(--sp-cyan),var(--sp-violet))]"
          style={{ left: pct(low), width: `calc(${pct(high)} - ${pct(low)})` }}
        />
        {threshold !== undefined && (
          <div className="absolute top-1 bottom-1 w-0.5 rounded bg-text/70" style={{ left: pct(threshold) }} />
        )}
        <div
          className="absolute top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-bg bg-text shadow-glow"
          style={{ left: pct(point) }}
        />
      </div>
      <figcaption className="mt-1 flex justify-between font-mono text-xs text-muted tabular-nums">
        <span>{fmt(low)}</span>
        <span>
          est. {fmt(point)}
          {threshold !== undefined && <> · threshold {fmt(threshold)}</>}
        </span>
        <span>{fmt(high)}</span>
      </figcaption>
    </figure>
  );
}
