import {
  Award,
  ClipboardCheck,
  FileStack,
  Gauge,
  ListChecks,
  LogOut,
  Menu,
  Network,
  Route as RouteIcon,
  ShieldCheck,
  Users,
  X,
  type LucideIcon,
  FileUser,
  ScrollText,
  TrendingUp,
} from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link, Navigate, NavLink, useLocation } from "react-router";
import { ButtonLink, Notice, Panel, cx } from "../design";
import { useAuth } from "../lib/auth";
import { useMyBadges } from "../lib/m4";
import { useReviewQueue } from "../lib/review";
import { Logo } from "./SiteHeader";
import { ThemeToggle } from "./ThemeToggle";

interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  end?: boolean;
  /** Items waiting for the user, from data the API already returns. */
  count?: number;
}

interface NavGroup {
  label: string | null;
  items: NavItem[];
}

function useStudentNav(enabled: boolean): NavGroup[] {
  const badges = useMyBadges();
  const pending = enabled
    ? (badges.data ?? []).reduce((n, b) => n + b.requests.filter((r) => r.status === "PENDING").length, 0)
    : 0;
  return [
    { label: null, items: [{ to: "/app", label: "Overview", icon: Gauge, end: true }] },
    {
      label: "Verify",
      items: [
        { to: "/app/evidence", label: "Evidence sources", icon: FileStack },
        { to: "/app/claims", label: "Claims", icon: ListChecks },
        { to: "/app/resume", label: "Resume check", icon: FileUser },
      ],
    },
    {
      label: "Grow",
      items: [
        { to: "/app/improve", label: "Improve skills", icon: TrendingUp },
        { to: "/app/skills", label: "Skill graph", icon: Network },
        { to: "/app/taskbridge", label: "TaskBridge", icon: RouteIcon },
      ],
    },
    { label: "Share", items: [{ to: "/app/badges", label: "LiveProof badges", icon: Award, count: pending }] },
    { label: "Account", items: [{ to: "/app/data", label: "Your data", icon: ShieldCheck }] },
  ];
}

function useStaffNav(): NavGroup[] {
  const queue = useReviewQueue();
  const { me } = useAuth();
  const admin: NavGroup[] = me?.user.role === "ADMIN"
    ? [{ label: "Administer", items: [{ to: "/app/admin", label: "Accounts and audit", icon: ScrollText }] }]
    : [];
  return [
    { label: null, items: [{ to: "/app", label: "Overview", icon: Gauge, end: true }] },
    {
      label: "Review",
      items: [
        { to: "/app/review", label: "Review queue", icon: ClipboardCheck, count: queue.data?.length },
        { to: "/app/marking", label: "Double-marking", icon: Users },
      ],
    },
    { label: "Explore", items: [{ to: "/app/skills", label: "Skill graph", icon: Network }] },
    ...admin,
  ];
}

export interface Crumb {
  label: string;
  to?: string;
}

/**
 * The app shell: a sidebar grouped by what the user is doing, a top bar with breadcrumbs, and a
 * page header. Calm by design: no 3D, no page transitions. With `studentOnly`, other roles are
 * sent home and students without consent see why nothing works yet (FR-AC-2). With `staffOnly`,
 * students are sent home (FR-FR-1..3). `focus` drops the sidebar for exam-like screens (CodeViva).
 */
export function AppLayout({
  title,
  intro,
  actions,
  crumbs,
  studentOnly = false,
  staffOnly = false,
  requireConsent = true,
  width = "default",
  focus = false,
  children,
}: {
  title: string;
  intro?: ReactNode;
  actions?: ReactNode;
  crumbs?: Crumb[];
  studentOnly?: boolean;
  staffOnly?: boolean;
  /** Off for pages a student must reach without consent, such as deleting their data. */
  requireConsent?: boolean;
  width?: "default" | "wide" | "full";
  focus?: boolean;
  children: ReactNode;
}) {
  const { me, loading } = useAuth();
  if (loading) return <p role="status" className="p-8 text-muted">Loading…</p>;
  if (!me) return <Navigate to="/signin" replace />;
  const isStudent = me.user.role === "STUDENT";
  if (studentOnly && !isStudent) return <Navigate to="/app" replace />;
  if (staffOnly && isStudent) return <Navigate to="/app" replace />;

  const blocked = studentOnly && requireConsent && !me.consentGranted;
  const body = (
    <PageBody title={title} intro={intro} actions={actions} width={width}>
      {blocked ? <ConsentGate /> : children}
    </PageBody>
  );

  if (focus) {
    return (
      <div className="min-h-dvh bg-canvas">
        <header className="flex h-(--sp-topbar) items-center gap-4 border-b border-line bg-surface px-4">
          <Logo to="/app" />
          {crumbs && <Breadcrumbs crumbs={crumbs} />}
        </header>
        <main id="main">{body}</main>
      </div>
    );
  }

  return (
    <Shell isStudent={isStudent} crumbs={crumbs ?? [{ label: title }]}>
      {body}
    </Shell>
  );
}

function PageBody({ title, intro, actions, width, children }: {
  title: string;
  intro?: ReactNode;
  actions?: ReactNode;
  width: "default" | "wide" | "full";
  children: ReactNode;
}) {
  const max = { default: "max-w-5xl", wide: "max-w-7xl", full: "max-w-none" }[width];
  return (
    <div className={cx("mx-auto w-full px-4 py-6 sm:px-6 lg:px-8 lg:py-8", max)}>
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold">{title}</h1>
          {intro && <div className="mt-1 max-w-3xl text-md text-muted">{intro}</div>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
      <div className="mt-6 space-y-6">{children}</div>
    </div>
  );
}

function ConsentGate() {
  return (
    <Panel title="Consent needed first">
      <p className="text-muted">SkillProof does not connect to GitHub or read any evidence until you give consent.</p>
      <ButtonLink to="/consent" className="mt-4">Review consent</ButtonLink>
    </Panel>
  );
}

function Shell({ isStudent, crumbs, children }: { isStudent: boolean; crumbs: Crumb[]; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const location = useLocation();
  // Close the mobile drawer after navigating.
  useEffect(() => setOpen(false), [location.pathname]);

  return (
    <div className="min-h-dvh bg-canvas lg:grid lg:grid-cols-[var(--sp-sidebar)_1fr]">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-sm focus:bg-surface focus:px-3 focus:py-2">
        Skip to content
      </a>
      <aside className="sticky top-0 hidden h-dvh border-r border-line bg-surface lg:block">
        <Sidebar isStudent={isStudent} />
      </aside>
      <MobileDrawer open={open} onClose={() => setOpen(false)}>
        <Sidebar isStudent={isStudent} />
      </MobileDrawer>
      <div className="min-w-0">
        <header className="sticky top-0 z-30 flex h-(--sp-topbar) items-center gap-3 border-b border-line bg-surface/95 px-4 backdrop-blur-sm sm:px-6 lg:px-8">
          <button
            type="button"
            onClick={() => setOpen(true)}
            aria-label="Open navigation"
            className="-ml-1 grid size-8 place-items-center rounded-sm text-muted hover:bg-surface-2 hover:text-ink lg:hidden"
          >
            <Menu aria-hidden="true" className="size-5" />
          </button>
          <Breadcrumbs crumbs={crumbs} />
        </header>
        <main id="main">{children}</main>
      </div>
    </div>
  );
}

function Breadcrumbs({ crumbs }: { crumbs: Crumb[] }) {
  return (
    <nav aria-label="Breadcrumb" className="min-w-0">
      <ol className="flex items-center gap-1.5 text-sm text-muted">
        {crumbs.map((c, i) => (
          <li key={i} className="flex min-w-0 items-center gap-1.5">
            {i > 0 && <span aria-hidden="true" className="text-faint">/</span>}
            {c.to ? (
              <Link to={c.to} className="truncate hover:text-ink">{c.label}</Link>
            ) : (
              <span aria-current={i === crumbs.length - 1 ? "page" : undefined} className="truncate font-medium text-ink">{c.label}</span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}

function Sidebar({ isStudent }: { isStudent: boolean }) {
  return (
    <div className="flex h-full flex-col">
      <div className="flex h-(--sp-topbar) items-center border-b border-line px-4">
        <Logo to="/app" />
      </div>
      {isStudent ? <StudentNav /> : <StaffNav />}
      <AccountBox />
    </div>
  );
}

function StudentNav() {
  return <NavGroups groups={useStudentNav(true)} />;
}

function StaffNav() {
  return <NavGroups groups={useStaffNav()} />;
}

function NavGroups({ groups }: { groups: NavGroup[] }) {
  return (
    <nav aria-label="App sections" className="flex-1 overflow-y-auto px-2 py-3">
      {groups.map((group, gi) => (
        <div key={gi} className={gi > 0 ? "mt-4" : ""}>
          {group.label && <p className="px-2 pb-1 text-xs font-medium text-faint">{group.label}</p>}
          <ul className="space-y-px">
            {group.items.map((item) => (
              <li key={item.to}>
                <NavLink
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) =>
                    cx(
                      "relative flex h-9 items-center gap-2.5 rounded-sm px-2.5 text-base transition-colors duration-(--sp-dur-fast) lg:h-8",
                      isActive
                        ? "bg-accent-soft font-medium text-ink before:absolute before:inset-y-1.5 before:-left-2 before:w-0.5 before:rounded-full before:bg-accent [&>svg]:text-accent"
                        : "text-muted hover:bg-surface-2 hover:text-ink",
                    )
                  }
                >
                  <item.icon aria-hidden="true" className="size-4 shrink-0" strokeWidth={1.75} />
                  <span className="flex-1 truncate">{item.label}</span>
                  {item.count ? (
                    <span className="rounded-xs bg-surface-2 px-1.5 font-mono text-xs text-ink tabular">
                      {item.count}
                      <span className="sr-only"> waiting</span>
                    </span>
                  ) : null}
                </NavLink>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  );
}

function AccountBox() {
  const { me, signOut } = useAuth();
  if (!me) return null;
  const role = { STUDENT: "Student", FACULTY: "Faculty", ADMIN: "Admin" }[me.user.role];
  return (
    <div className="border-t border-line p-3">
      <div className="flex items-center gap-2.5 px-1">
        <span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-sm bg-surface-2 text-sm font-semibold text-ink">
          {me.user.name.trim().charAt(0).toUpperCase() || "?"}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-base font-medium">{me.user.name}</p>
          <p className="truncate text-xs text-muted" title={me.user.email}>{role}</p>
        </div>
        <ThemeToggle />
      </div>
      <button
        type="button"
        onClick={signOut}
        className="mt-2 flex h-9 w-full items-center gap-2.5 rounded-sm px-2.5 text-base text-muted transition-colors duration-(--sp-dur-fast) hover:bg-danger-soft hover:text-danger lg:h-8"
      >
        <LogOut aria-hidden="true" className="size-4" strokeWidth={1.75} />
        Sign out
      </button>
    </div>
  );
}

/** Native <dialog> drawer: focus is trapped and Escape closes it. */
function MobileDrawer({ open, onClose, children }: { open: boolean; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal?.();
    if (!open && dialog.open) dialog.close?.();
  }, [open]);
  return (
    <dialog
      ref={ref}
      aria-label="Navigation"
      onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && onClose()}
      className="m-0 h-dvh max-h-none w-[min(85vw,var(--sp-sidebar))] border-r border-line bg-surface p-0 text-ink backdrop:bg-black/40 lg:hidden"
    >
      {open && (
        <>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close navigation"
            className="absolute top-2.5 right-2 grid size-8 place-items-center rounded-sm text-muted hover:bg-surface-2"
          >
            <X aria-hidden="true" className="size-5" />
          </button>
          {children}
        </>
      )}
    </dialog>
  );
}

/** A titled block of a page. Kept for the many pages that use it; draws a Panel. */
export function Section({ title, description, actions, children, id }: {
  title: string;
  description?: ReactNode;
  actions?: ReactNode;
  children?: ReactNode;
  id?: string;
}) {
  return (
    <Panel id={id} title={title} description={description} actions={actions}>
      {children}
    </Panel>
  );
}

export { Notice };

/** Short error text for a failed request: the backend's problem detail when there is one. */
export function errorText(error: unknown): string {
  return error instanceof Error ? error.message : "Something went wrong. Try again.";
}
