import type { InputHTMLAttributes, ReactNode } from "react";
import { SiteHeader } from "../../components/SiteHeader";
import { Card, ErrorNote, Input, Label } from "../../design";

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
      <Label htmlFor={id} hint={hint} hintId={`${id}-hint`}>{label}</Label>
      <Input id={id} aria-describedby={hint ? `${id}-hint` : undefined} className="mt-1" {...input} />
    </div>
  );
}

/** Kept for the pages that import it from here; an ErrorNote. */
export function FormError({ message }: { message: string | null }) {
  return <ErrorNote message={message} />;
}
