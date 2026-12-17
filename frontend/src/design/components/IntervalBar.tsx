import { cx } from "../cx";

interface IntervalBarProps {
  /** Point estimate, 0..1 */
  point: number;
  /** 90% interval bounds, 0..1 */
  low: number;
  high: number;
  /** Threshold for the claimed level (rule R2), 0..1 */
  threshold?: number;
  /** Colour of the interval band: the verdict it led to. */
  tone?: "accent" | "supported" | "weak" | "insufficient";
  /** Hide the 0 to 1 scale labels (for tables). */
  compact?: boolean;
  className?: string;
}

const clamp = (v: number) => Math.min(1, Math.max(0, v));
const pct = (v: number) => `${clamp(v) * 100}%`;
const fmt = (v: number) => v.toFixed(2);

const bands = {
  accent: "bg-accent",
  supported: "bg-supported",
  weak: "bg-weak",
  insufficient: "bg-insufficient",
};

/**
 * The interval instrument: a 0 to 1 scale with the 90% interval as a band, the estimate as a
 * marker and the claimed level's threshold as a dashed rule. "How sure" reads as clearly as "what".
 */
export function IntervalBar({ point, low, high, threshold, tone = "accent", compact = false, className }: IntervalBarProps) {
  const label =
    `Estimate ${fmt(point)}, 90% interval ${fmt(low)} to ${fmt(high)}` +
    (threshold !== undefined ? `, threshold ${fmt(threshold)}` : "");

  return (
    <figure className={cx("w-full", className)}>
      <div role="img" aria-label={label} className={cx("relative", compact ? "h-4" : "h-9")}>
        {/* track with quarter ticks */}
        <div className="absolute inset-x-0 top-1/2 h-px -translate-y-1/2 bg-line-strong" />
        {!compact &&
          [0, 0.25, 0.5, 0.75, 1].map((t) => (
            <div key={t} className="absolute top-1/2 h-2 w-px -translate-y-1/2 bg-line-strong" style={{ left: pct(t) }} />
          ))}
        {/* 90% interval */}
        <div
          className={cx("absolute top-1/2 -translate-y-1/2 rounded-[2px] opacity-30", bands[tone], compact ? "h-2" : "h-3")}
          style={{ left: pct(low), width: `calc(${pct(high)} - ${pct(low)})` }}
        />
        <div
          className={cx("absolute top-1/2 h-px -translate-y-1/2", bands[tone])}
          style={{ left: pct(low), width: `calc(${pct(high)} - ${pct(low)})` }}
        />
        {/* threshold for the claimed level */}
        {threshold !== undefined && (
          <div
            className={cx("absolute border-l border-dashed border-ink", compact ? "inset-y-0" : "top-0.5 bottom-0.5")}
            style={{ left: pct(threshold) }}
          />
        )}
        {/* estimate */}
        <div
          className={cx("absolute top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-surface", bands[tone], compact ? "size-2.5" : "size-3.5")}
          style={{ left: pct(point) }}
        />
      </div>
      {!compact && (
        <figcaption aria-hidden="true" className="relative mt-1 h-4 font-mono text-xs text-faint tabular">
          {/* Scale labels give way to the threshold label when they would collide. */}
          {[
            { at: 0, text: "0", cls: "left-0" },
            { at: 0.5, text: "0.5", cls: "left-1/2 -translate-x-1/2" },
            { at: 1, text: "1", cls: "right-0" },
          ]
            .filter((t) => threshold === undefined || Math.abs(t.at - threshold) > 0.12)
            .map((t) => (
              <span key={t.text} className={cx("absolute", t.cls)}>{t.text}</span>
            ))}
          {threshold !== undefined && (
            <span
              className="absolute -translate-x-1/2 bg-surface px-1 text-ink"
              style={{ left: pct(threshold) }}
            >
              {fmt(threshold)}
            </span>
          )}
        </figcaption>
      )}
    </figure>
  );
}
