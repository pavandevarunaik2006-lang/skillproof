import { Link } from "react-router";

export function SiteFooter() {
  return (
    <footer className="border-t border-glass-border">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-8 text-sm text-faint">
        <p>SkillProof · BE CSE mini-project, Srinivas Institute of Technology, Mangaluru · 2026–27</p>
        <nav aria-label="Footer" className="flex gap-5">
          <Link to="/design" className="hover:text-text">Design system</Link>
          <a href="#privacy" className="hover:text-text">Privacy</a>
        </nav>
      </div>
    </footer>
  );
}
