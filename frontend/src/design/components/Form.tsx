import { CircleAlert } from "lucide-react";
import type { InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from "react";
import { cx } from "../cx";

const control =
  "block w-full rounded-sm border border-line-strong bg-surface text-base text-ink placeholder:text-faint " +
  "transition-colors duration-(--sp-dur-fast) hover:border-faint focus:border-accent focus:outline-none " +
  "focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-(--sp-focus) " +
  "disabled:cursor-not-allowed disabled:bg-surface-2 aria-invalid:border-danger";

export function Input({ className, ...rest }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={cx(control, "h-9 px-3", className)} {...rest} />;
}

export function Textarea({ className, ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={cx(control, "px-3 py-2 leading-relaxed", className)} {...rest} />;
}

export function Select({ className, children, ...rest }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select className={cx(control, "h-9 w-auto min-w-32 pr-8 pl-3", className)} {...rest}>
      {children}
    </select>
  );
}

/** A label above a control, with an optional hint below it. `id` must match the control's id. */
export function Label({ htmlFor, children, hint, hintId, className }: {
  htmlFor: string;
  children: ReactNode;
  hint?: ReactNode;
  hintId?: string;
  className?: string;
}) {
  return (
    <div className={className}>
      <label htmlFor={htmlFor} className="block text-sm font-medium text-ink">{children}</label>
      {hint && <p id={hintId} className="mt-0.5 text-sm text-muted">{hint}</p>}
    </div>
  );
}

/** A radio or checkbox drawn as a selectable row, for short lists of choices. */
export function ChoiceRow({ children, description, className, ...input }: {
  children: ReactNode;
  description?: ReactNode;
  className?: string;
} & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label
      className={cx(
        "flex cursor-pointer items-start gap-3 rounded-sm border border-line bg-surface px-3 py-2.5 text-base",
        "hover:border-line-strong has-[:checked]:border-accent has-[:checked]:bg-accent-soft has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-(--sp-focus)",
        className,
      )}
    >
      <input className="mt-0.5 size-4 shrink-0 accent-(--sp-accent) focus-visible:outline-none" {...input} />
      <span className="min-w-0">
        <span className="font-medium">{children}</span>
        {description && <span className="block text-sm text-muted">{description}</span>}
      </span>
    </label>
  );
}

/** An error the user can act on, announced to screen readers. */
export function ErrorNote({ message, className }: { message: ReactNode | null | undefined; className?: string }) {
  if (!message) return null;
  return (
    <p role="alert" className={cx("flex items-start gap-2 rounded-sm bg-danger-soft px-3 py-2 text-sm text-danger", className)}>
      <CircleAlert aria-hidden="true" className="mt-px size-4 shrink-0" />
      <span>{message}</span>
    </p>
  );
}
