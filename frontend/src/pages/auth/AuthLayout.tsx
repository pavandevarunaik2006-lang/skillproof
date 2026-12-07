import type { InputHTMLAttributes, ReactNode } from "react";
import { SiteHeader } from "../../components/SiteHeader";
import { Card } from "../../design";

/** Calm layout for account screens: no 3D, minimal motion. */
export function AuthLayout({ title, intro, children }: { title: string; intro?: ReactNode; children: ReactNode }) {
  return (
    <>
      <SiteHeader />
      <main id="main" className="mx-auto grid min-h-[calc(100dvh-4rem)] max-w-md place-items-center px-5 py-12">
        <Card className="w-full p-8">
          <h1 className="text-2xl font-bold">{title}</h1>
          {intro && <div className="mt-2 text-sm text-muted">{intro}</div>}
          <div className="mt-6">{children}</div>
        </Card>
      </main>
    </>
  );
}

export function Field({
  label,
  hint,
  ...input
}: { label: string; hint?: string } & InputHTMLAttributes<HTMLInputElement> & { name: string }) {
  const id = `field-${input.name}`;
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-medium text-text">
        {label}
      </label>
      <input
        id={id}
        aria-describedby={hint ? `${id}-hint` : undefined}
        className="mt-1.5 block h-11 w-full rounded-md border border-glass-border bg-bg px-3 text-text placeholder:text-faint focus:border-cyan focus:outline-none focus-visible:outline-2 focus-visible:outline-(--sp-focus)"
        {...input}
      />
      {hint && (
        <p id={`${id}-hint`} className="mt-1 text-xs text-faint">
          {hint}
        </p>
      )}
    </div>
  );
}

export function FormError({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p role="alert" className="rounded-md border border-[color-mix(in_srgb,var(--sp-danger)_45%,transparent)] px-3 py-2 text-sm text-danger">
      {message}
    </p>
  );
}
