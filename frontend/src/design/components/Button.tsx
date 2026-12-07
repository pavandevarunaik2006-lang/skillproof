import { motion, useMotionValue, useSpring } from "motion/react";
import type { ComponentPropsWithoutRef, PointerEvent, ReactNode } from "react";
import { Link } from "react-router";
import { cx } from "../cx";
import { usePrefersReducedMotion } from "../useReducedMotion";

type Variant = "primary" | "secondary" | "ghost";
type Size = "sm" | "md" | "lg";

const base =
  "inline-flex items-center justify-center gap-2 rounded-full font-medium whitespace-nowrap select-none " +
  "transition-[background-color,box-shadow,color,opacity] duration-(--sp-dur-fast) ease-out-expo " +
  "disabled:opacity-50 disabled:pointer-events-none";

const variants: Record<Variant, string> = {
  primary:
    "text-on-accent bg-[linear-gradient(110deg,var(--sp-cyan),var(--sp-violet))] shadow-glow hover:brightness-110",
  secondary: "text-text bg-glass border border-glass-border backdrop-blur-md hover:bg-surface-2",
  ghost: "text-muted hover:text-text hover:bg-surface-2/60",
};

const sizes: Record<Size, string> = {
  sm: "h-9 px-4 text-sm",
  md: "h-11 px-5 text-[0.9375rem]",
  lg: "h-13 px-7 text-base",
};

interface CommonProps {
  variant?: Variant;
  size?: Size;
  /** Follows the pointer slightly on hover. Off automatically for reduced motion. */
  magnetic?: boolean;
  children: ReactNode;
  className?: string;
}

type ButtonProps = CommonProps & Omit<ComponentPropsWithoutRef<"button">, keyof CommonProps>;

export function Button({ variant = "primary", size = "md", magnetic = false, className, children, ...rest }: ButtonProps) {
  const classes = cx(base, variants[variant], sizes[size], className);
  return (
    <Magnetic enabled={magnetic}>
      <button className={classes} {...rest}>
        {children}
      </button>
    </Magnetic>
  );
}

type ButtonLinkProps = CommonProps & { to: string; "aria-label"?: string };

/** A link styled as a button, for navigation (React Router or in-page anchors). */
export function ButtonLink({ variant = "primary", size = "md", magnetic = false, className, children, to, ...rest }: ButtonLinkProps) {
  const classes = cx(base, variants[variant], sizes[size], className);
  const link = to.startsWith("#") ? (
    <a href={to} className={classes} {...rest}>
      {children}
    </a>
  ) : (
    <Link to={to} className={classes} {...rest}>
      {children}
    </Link>
  );
  return <Magnetic enabled={magnetic}>{link}</Magnetic>;
}

function Magnetic({ enabled, children }: { enabled: boolean; children: ReactNode }) {
  const reduced = usePrefersReducedMotion();
  const x = useSpring(useMotionValue(0), { stiffness: 260, damping: 18, mass: 0.4 });
  const y = useSpring(useMotionValue(0), { stiffness: 260, damping: 18, mass: 0.4 });

  if (!enabled || reduced) return <>{children}</>;

  const onMove = (e: PointerEvent<HTMLSpanElement>) => {
    if (e.pointerType !== "mouse") return;
    const box = e.currentTarget.getBoundingClientRect();
    x.set((e.clientX - (box.left + box.width / 2)) * 0.25);
    y.set((e.clientY - (box.top + box.height / 2)) * 0.35);
  };
  const reset = () => {
    x.set(0);
    y.set(0);
  };

  return (
    <motion.span className="inline-flex" style={{ x, y }} onPointerMove={onMove} onPointerLeave={reset}>
      {children}
    </motion.span>
  );
}
