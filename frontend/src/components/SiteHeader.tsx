import { Link } from "react-router";
import { ButtonLink } from "../design";
import { useAuth } from "../lib/auth";
import { ThemeToggle } from "./ThemeToggle";

export function Logo() {
  return (
    <Link to="/" className="flex items-center gap-2 font-display text-lg font-bold text-text">
      <svg aria-hidden="true" viewBox="0 0 32 32" className="size-7">
        <defs>
          <linearGradient id="sp-logo" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="var(--sp-cyan)" />
            <stop offset="1" stopColor="var(--sp-violet)" />
          </linearGradient>
        </defs>
        <rect width="32" height="32" rx="8" fill="var(--sp-surface-2)" />
        <path d="M8 17l5 5 11-12" fill="none" stroke="url(#sp-logo)" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      SkillProof
    </Link>
  );
}

export function SiteHeader({ marketing = false }: { marketing?: boolean }) {
  const { me } = useAuth();
  return (
    <header className="sticky top-0 z-40 border-b border-glass-border bg-[color-mix(in_srgb,var(--sp-bg)_72%,transparent)] backdrop-blur-xl">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:top-3 focus:left-3 focus:rounded-md focus:bg-surface focus:px-3 focus:py-2">
        Skip to content
      </a>
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-6 px-5">
        <Logo />
        {marketing && (
          <nav aria-label="Sections" className="hidden gap-5 text-sm text-muted md:flex">
            <a className="hover:text-text" href="#how">How it works</a>
            <a className="hover:text-text" href="#features">Features</a>
            <a className="hover:text-text" href="#different">Why it's different</a>
            <a className="hover:text-text" href="#privacy">Privacy</a>
          </nav>
        )}
        <div className="ml-auto flex items-center gap-2">
          <ThemeToggle />
          {me ? (
            <ButtonLink to="/app" size="sm" variant="secondary">Open app</ButtonLink>
          ) : (
            <>
              <ButtonLink to="/signin" size="sm" variant="ghost">Sign in</ButtonLink>
              <ButtonLink to="/signup" size="sm">Get started</ButtonLink>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
