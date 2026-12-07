import type { ComponentPropsWithoutRef } from "react";
import { cx } from "../cx";

/** Solid raised surface for content blocks. */
export function Card({ className, ...rest }: ComponentPropsWithoutRef<"div">) {
  return <div className={cx("rounded-lg border border-glass-border bg-surface p-6 shadow-card", className)} {...rest} />;
}

/**
 * Frosted glass panel. Background opacity is high enough that text keeps AA contrast
 * whatever sits behind it (checked against --sp-bg in tokens.test.ts).
 */
export function GlassPanel({ className, ...rest }: ComponentPropsWithoutRef<"div">) {
  return (
    <div
      className={cx("rounded-lg border border-glass-border bg-glass p-6 shadow-card backdrop-blur-xl backdrop-saturate-150", className)}
      {...rest}
    />
  );
}
