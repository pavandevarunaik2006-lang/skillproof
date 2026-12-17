import { Link } from "react-router";
import { LogoMark } from "./SiteHeader";

export function SiteFooter() {
  return (
    <footer className="border-t border-line bg-surface">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-8 text-sm text-muted">
        <p className="flex items-center gap-2">
          <LogoMark className="size-4" />
          SkillProof, a BE CSE mini-project at Srinivas Institute of Technology, Mangaluru (2026–27).
        </p>
        <nav aria-label="Footer" className="flex gap-5">
          <Link to="/design" className="hover:text-ink">Design system</Link>
          <a href="/#privacy" className="hover:text-ink">Privacy</a>
        </nav>
      </div>
    </footer>
  );
}
