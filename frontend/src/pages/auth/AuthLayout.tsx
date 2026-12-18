import type { InputHTMLAttributes, ReactNode } from "react";
import { SiteHeader } from "../../components/SiteHeader";
import { HeroBackdrop } from "../landing/motion";
import { Card, ErrorNote, Input, Label, cx } from "../../design";

/** Calm layout for account screens: one column, no motion. `wide` for reading (consent). */
export function AuthLayout({ title, intro, wide = false, children }: { title: string; intro?: ReactNode; wide?: boolean; children: ReactNode }) {
  return (
    <div className="relative isolate min-h-dvh overflow-clip bg-canvas">
      {!wide && <HeroBackdrop />}
      <SiteHeader />
      <main id="main" className={cx("relative mx-auto px-5 py-12 sm:py-16", wide ? "max-w-2xl" : "max-w-md")}>
        <h1 className="font-serif text-[length:var(--sp-text-2xl)] leading-tight font-semibold">{title}</h1>
        {intro && <div className="mt-2 text-base text-muted">{intro}</div>}
        <Card className="mt-6 p-6 sm:p-8">{children}</Card>
      </main>
    </div>
  );
}

export function Field({
  label,
  hint,
  error,
  ...input
}: { label: string; hint?: string; error?: string | null } & InputHTMLAttributes<HTMLInputElement> & { name: string }) {
  const id = `field-${input.name}`;
  const describedBy = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(" ") || undefined;
  return (
    <div>
      <Label htmlFor={id} hint={hint} hintId={`${id}-hint`}>{label}</Label>
      <Input
        id={id}
        aria-describedby={describedBy}
        aria-invalid={error ? true : undefined}
        className={error ? "mt-1 border-danger" : "mt-1"}
        {...input}
      />
      {error && <p id={`${id}-error`} className="mt-1 text-sm text-danger">{error}</p>}
    </div>
  );
}

/** Kept for the pages that import it from here; an ErrorNote. */
export function FormError({ message }: { message: string | null }) {
  return <ErrorNote message={message} />;
}
