import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router";
import { GraduationCap, ShieldCheck, UserCheck } from "lucide-react";
import { Button } from "../../design";
import { useAuth } from "../../lib/auth";
import { AuthLayout, Field, FormError } from "./AuthLayout";

export default function SignInPage() {
  const { signIn } = useAuth();
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<{ email?: string; password?: string }>({});

  const enter = async (email: string, password: string) => {
    setBusy(true);
    setError(null);
    try {
      await signIn(email, password);
      navigate("/app");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign-in failed.");
    } finally {
      setBusy(false);
    }
  };

  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const email = String(form.get("email") ?? "").trim();
    const password = String(form.get("password") ?? "");
    const problems = {
      email: !email ? "Enter your email." : !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? "Enter an email like name@college.edu." : undefined,
      password: password ? undefined : "Enter your password.",
    };
    setFieldErrors(problems);
    if (problems.email || problems.password) return;
    void enter(email, password);
  };

  return (
    <AuthLayout
      title="Sign in"
      intro={
        <>
          New here? <Link to="/signup" className="sp-link">Create a student account</Link>.
        </>
      }
    >
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        <Field label="Email" name="email" type="email" autoComplete="email" required error={fieldErrors.email} />
        <Field label="Password" name="password" type="password" autoComplete="current-password" required error={fieldErrors.password} />
        <FormError message={error} />
        <Button type="submit" className="w-full" disabled={busy}>
          {busy ? "Signing in…" : "Sign in"}
        </Button>
      </form>
      {DEMO_ENABLED && <DemoAccounts busy={busy} onPick={(email) => void enter(email, DEMO_PASSWORD)} />}
    </AuthLayout>
  );
}

/**
 * Demo accounts made by seed/seed_demo.py. Shown only in development or when the build sets
 * VITE_DEMO=1, so a real deployment never advertises them.
 */
const DEMO_ENABLED = import.meta.env.DEV || import.meta.env.VITE_DEMO === "1";
const DEMO_PASSWORD = "SkillProof-Demo-2026";
const DEMO_ACCOUNTS = [
  { email: "demo.student@skillproof.test", role: "Student", what: "Claims, evidence, vivas, a badge", icon: GraduationCap },
  { email: "demo.faculty@skillproof.test", role: "Faculty", what: "Review queue and blind marking", icon: UserCheck },
  { email: "demo.admin@skillproof.test", role: "Admin", what: "Staff accounts and the audit log", icon: ShieldCheck },
];

function DemoAccounts({ busy, onPick }: { busy: boolean; onPick: (email: string) => void }) {
  return (
    <section aria-labelledby="demo-accounts" className="mt-6 border-t border-line pt-5">
      <h2 id="demo-accounts" className="text-base font-semibold">Demo accounts</h2>
      <p className="mt-0.5 text-sm text-muted">
        Seeded with real pipeline results. Password for all three: <span className="font-mono text-ink">{DEMO_PASSWORD}</span>
      </p>
      <ul className="mt-3 space-y-1.5">
        {DEMO_ACCOUNTS.map((a) => (
          <li key={a.email}>
            <button
              type="button"
              disabled={busy}
              onClick={() => onPick(a.email)}
              className="group flex w-full items-center gap-3 rounded-sm border border-line px-3 py-2 text-left transition-colors duration-(--sp-dur-fast) hover:border-accent hover:bg-accent-soft disabled:opacity-60"
            >
              <a.icon aria-hidden="true" className="size-4 shrink-0 text-muted group-hover:text-accent" />
              <span className="min-w-0 flex-1">
                <span className="block text-base font-medium">Sign in as {a.role}</span>
                <span className="block truncate text-sm text-muted">{a.what} · <span className="font-mono">{a.email}</span></span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
