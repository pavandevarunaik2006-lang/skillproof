import { animate, useInView } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { duration, ease } from "../motion";
import { usePrefersReducedMotion } from "../useReducedMotion";

interface StatProps {
  label: string;
  value: number;
  decimals?: number;
  suffix?: string;
}

/** A number that counts up once when it scrolls into view (static for reduced motion). */
export function Stat({ label, value, decimals = 0, suffix = "" }: StatProps) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, margin: "-10% 0px" });
  const reduced = usePrefersReducedMotion();
  const [shown, setShown] = useState(reduced ? value : 0);

  useEffect(() => {
    if (reduced) {
      setShown(value);
      return;
    }
    if (!inView) return;
    const controls = animate(0, value, { duration: duration.slow * 3, ease: ease.out, onUpdate: setShown });
    return () => controls.stop();
  }, [inView, reduced, value]);

  const text = shown.toFixed(decimals) + suffix;
  // A self-contained <dl>: label first in the markup, shown under the number with flex-col-reverse.
  return (
    <dl className="flex flex-col-reverse">
      <dt className="mt-1 text-sm text-muted">{label}</dt>
      <dd className="font-display text-4xl font-bold tabular-nums text-text">
        {/* Screen readers get the final value, not every animation frame. */}
        <span ref={ref} aria-hidden="true">
          {text}
        </span>
        <span className="sr-only">{value.toFixed(decimals) + suffix}</span>
      </dd>
    </dl>
  );
}
