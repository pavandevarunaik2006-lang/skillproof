import type { ReactNode } from "react";
import { cx } from "../cx";

type Tone = "neutral" | "accent" | "supported" | "weak" | "insufficient" | "danger";

const tones: Record<Tone, string> = {
  neutral: "text-muted border-glass-border bg-surface-2/60",
  accent: "text-accent border-[color-mix(in_srgb,var(--sp-cyan)_35%,transparent)] bg-[color-mix(in_srgb,var(--sp-cyan)_10%,transparent)]",
  supported: "text-supported border-[color-mix(in_srgb,var(--sp-supported)_35%,transparent)] bg-[color-mix(in_srgb,var(--sp-supported)_10%,transparent)]",
  weak: "text-weak border-[color-mix(in_srgb,var(--sp-weak)_35%,transparent)] bg-[color-mix(in_srgb,var(--sp-weak)_10%,transparent)]",
  insufficient: "text-insufficient border-[color-mix(in_srgb,var(--sp-insufficient)_35%,transparent)] bg-[color-mix(in_srgb,var(--sp-insufficient)_10%,transparent)]",
  danger: "text-danger border-[color-mix(in_srgb,var(--sp-danger)_35%,transparent)] bg-[color-mix(in_srgb,var(--sp-danger)_10%,transparent)]",
};

export function Badge({ tone = "neutral", children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return (
    <span className={cx("inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium", tones[tone], className)}>
      {children}
    </span>
  );
}
