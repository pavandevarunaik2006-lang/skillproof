import type { ReactNode } from "react";
import { cx } from "../cx";

export type Tone = "neutral" | "accent" | "supported" | "weak" | "insufficient" | "danger";

const tones: Record<Tone, string> = {
  neutral: "bg-surface-2 text-muted",
  accent: "bg-accent-soft text-accent",
  supported: "bg-supported-soft text-supported",
  weak: "bg-weak-soft text-weak",
  insufficient: "bg-insufficient-soft text-insufficient",
  danger: "bg-danger-soft text-danger",
};

/** A small status label. Square corners on purpose: a record's annotation, not a button. */
export function Tag({ tone = "neutral", icon, children, className }: {
  tone?: Tone;
  icon?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cx(
        "inline-flex items-center gap-1 rounded-xs px-1.5 py-px text-xs font-medium whitespace-nowrap [&_svg]:size-3.5",
        tones[tone],
        className,
      )}
    >
      {icon}
      {children}
    </span>
  );
}
