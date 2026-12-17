import type { ComponentPropsWithoutRef, ReactNode } from "react";
import { Link } from "react-router";
import { cx } from "../cx";

type Variant = "primary" | "secondary" | "ghost" | "danger";
type Size = "sm" | "md" | "lg";

const base =
  "inline-flex items-center justify-center gap-1.5 rounded-sm font-medium whitespace-nowrap select-none " +
  "transition-colors duration-(--sp-dur-fast) ease-out " +
  "disabled:cursor-not-allowed disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0";

const variants: Record<Variant, string> = {
  primary: "bg-accent text-on-accent hover:bg-accent-hover",
  secondary: "border border-line-strong bg-surface text-ink hover:bg-surface-2",
  ghost: "text-muted hover:bg-surface-2 hover:text-ink",
  danger: "border border-line-strong bg-surface text-danger hover:bg-danger-soft",
};

const sizes: Record<Size, string> = {
  sm: "h-8 px-3 text-sm",
  md: "h-9 px-3.5 text-base",
  lg: "h-11 px-5 text-md",
};

interface CommonProps {
  variant?: Variant;
  size?: Size;
  /** An icon before the label (lucide-react). */
  icon?: ReactNode;
  children: ReactNode;
  className?: string;
}

type ButtonProps = CommonProps & Omit<ComponentPropsWithoutRef<"button">, keyof CommonProps>;

export function Button({ variant = "primary", size = "md", icon, className, children, type = "button", ...rest }: ButtonProps) {
  return (
    <button type={type} className={cx(base, variants[variant], sizes[size], className)} {...rest}>
      {icon}
      {children}
    </button>
  );
}

type ButtonLinkProps = CommonProps & { to: string; "aria-label"?: string };

/** A link styled as a button, for navigation (React Router or in-page anchors). */
export function ButtonLink({ variant = "primary", size = "md", icon, className, children, to, ...rest }: ButtonLinkProps) {
  const classes = cx(base, variants[variant], sizes[size], className);
  if (to.startsWith("#") || to.startsWith("http")) {
    return (
      <a href={to} className={classes} {...rest}>
        {icon}
        {children}
      </a>
    );
  }
  return (
    <Link to={to} className={classes} {...rest}>
      {icon}
      {children}
    </Link>
  );
}
