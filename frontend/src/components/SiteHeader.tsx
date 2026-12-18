import { Link } from "react-router";
import { ButtonLink } from "../design";
import { useAuth } from "../lib/auth";
import { ThemeToggle } from "./ThemeToggle";

/** The mark is the evidence ladder itself: rising steps, the last one reached. */
export function LogoMark({ className = "size-6" }: { className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className={className}>
      <rect x="2" y="15" width="4" height="7" rx="1" fill="var(--sp-line-strong)" />
      <rect x="8" y="10" width="4" height="12" rx="1" fill="var(--sp-line-strong)" />
      <rect x="14" y="5" width="4" height="17" rx="1" fill="var(--sp-accent)" />
      <rect x="20" y="2" width="2" height="20" rx="1" fill="var(--sp-accent)" opacity="0.45" />
    </svg>
  );
}

export function Logo({ to = "/" }: { to?: string }) {
  return (
    <Link to={to} className="flex items-center gap-2 text-md font-semibold tracking-tight text-ink">
      <LogoMark />
      SkillProof
    </Link>
  );
}

export function SiteHeader({ marketing = false }: { marketing?: boolean }) {
  const { me } = useAuth();
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-canvas/90 backdrop-blur-sm">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:top-3 focus:left-3 focus:rounded-sm focus:bg-surface focus:px-3 focus:py-2">
        Skip to content
      </a>
      <div className="mx-auto flex h-14 max-w-6xl items-center gap-8 px-5">
        <Logo />
        {marketing && (
          <nav aria-label="Sections" className="hidden gap-6 text-base text-muted md:flex">
            <a className="hover:text-ink" href="/#how">How it works</a>
            <a className="hover:text-ink" href="/#features">Modules</a>
            <a className="hover:text-ink" href="/#different">Comparison</a>
            <a className="hover:text-ink" href="/#privacy">Privacy</a>
            <Link className="font-medium text-accent hover:text-accent-hover" to="/demo">Demo</Link>
          </nav>
        )}
        <div className="ml-auto flex items-center gap-2">
          <ThemeToggle />
          {me ? (
            <ButtonLink to="/app" size="sm">Open app</ButtonLink>
          ) : (
            <>
              <ButtonLink to="/signin" size="sm" variant="ghost">Sign in</ButtonLink>
              <ButtonLink to="/signup" size="sm">Create account</ButtonLink>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
