import type { ReactNode } from "react";
import { Navigate, NavLink } from "react-router";
import { ButtonLink, Card, cx } from "../design";
import { useAuth } from "../lib/auth";
import { SiteHeader } from "./SiteHeader";

const STUDENT_LINKS = [
  { to: "/app", label: "Home", end: true },
  { to: "/app/evidence", label: "Evidence" },
  { to: "/app/claims", label: "Claims" },
  { to: "/app/skills", label: "Skill graph" },
  { to: "/app/taskbridge", label: "TaskBridge" },
  { to: "/app/badges", label: "Badges" },
  { to: "/app/data", label: "Your data" },
];

const STAFF_LINKS = [
  { to: "/app", label: "Home", end: true },
  { to: "/app/review", label: "Review queue" },
  { to: "/app/marking", label: "Double-marking" },
  { to: "/app/skills", label: "Skill graph" },
];

/**
 * Calm shell for app screens: header, section nav, no 3D. With `studentOnly`, other roles are
 * sent home and students without consent see why nothing works yet (FR-AC-2). With `staffOnly`,
 * students are sent home (faculty review and marking, FR-FR-1..3).
 */
export function AppLayout({ title, intro, studentOnly = false, staffOnly = false, requireConsent = true, children }: {
  title: string;
  intro?: ReactNode;
  studentOnly?: boolean;
  staffOnly?: boolean;
  /** Off for pages a student must reach without consent, such as deleting their data. */
  requireConsent?: boolean;
  children: ReactNode;
}) {
  const { me, loading } = useAuth();
  if (loading) return <p className="p-8 text-muted">Loading…</p>;
  if (!me) return <Navigate to="/signin" replace />;
  const isStudent = me.user.role === "STUDENT";
  if (studentOnly && !isStudent) return <Navigate to="/app" replace />;
  if (staffOnly && isStudent) return <Navigate to="/app" replace />;
  const links = isStudent ? STUDENT_LINKS : STAFF_LINKS;

  return (
    <>
      <SiteHeader />
      <main id="main" className="mx-auto max-w-5xl px-5 py-10">
        <nav aria-label="App sections" className="mb-8 flex flex-wrap gap-1 border-b border-glass-border">
          {links.map((link) => (
            <NavLink
              key={link.to}
              to={link.to}
              end={link.end}
              className={({ isActive }) =>
                cx(
                  "-mb-px border-b-2 px-3 py-2 text-sm font-medium",
                  isActive ? "border-cyan text-text" : "border-transparent text-muted hover:text-text",
                )
              }
            >
              {link.label}
            </NavLink>
          ))}
        </nav>
        <h1 className="text-3xl font-bold">{title}</h1>
        {intro && <div className="mt-2 max-w-3xl text-muted">{intro}</div>}
        {studentOnly && requireConsent && !me.consentGranted ? (
          <Card className="mt-8">
            <h2 className="text-lg font-bold">Consent needed first</h2>
            <p className="mt-2 text-muted">
              SkillProof does not connect to GitHub or read any evidence until you give consent.
            </p>
            <ButtonLink to="/consent" className="mt-4">Review consent</ButtonLink>
          </Card>
        ) : (
          <div className="mt-8 space-y-6">{children}</div>
        )}
      </main>
    </>
  );
}

export function Section({ title, description, actions, children }: {
  title: string;
  description?: ReactNode;
  actions?: ReactNode;
  children?: ReactNode;
}) {
  const id = `section-${title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
  return (
    <Card role="region" aria-labelledby={id}>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 id={id} className="text-lg font-bold">{title}</h2>
          {description && <div className="mt-1 text-sm text-muted">{description}</div>}
        </div>
        {actions}
      </div>
      {children && <div className="mt-5">{children}</div>}
    </Card>
  );
}

/** Short error text for a failed request: the backend's problem detail when there is one. */
export function errorText(error: unknown): string {
  return error instanceof Error ? error.message : "Something went wrong. Try again.";
}
