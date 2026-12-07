import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router";
import { Button } from "../../design";
import { useAuth } from "../../lib/auth";
import { AuthLayout, Field, FormError } from "./AuthLayout";

/** Public sign-up creates STUDENT accounts only; faculty accounts are made by an admin (D4). */
export default function SignUpPage() {
  const { signUp } = useAuth();
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const onSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setBusy(true);
    setError(null);
    try {
      await signUp({
        name: String(form.get("name")),
        email: String(form.get("email")),
        password: String(form.get("password")),
        usn: String(form.get("usn") ?? "") || undefined,
      });
      navigate("/consent");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign-up failed.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthLayout
      title="Create a student account"
      intro={
        <>
          Already registered? <Link to="/signin" className="text-accent underline-offset-4 hover:underline">Sign in</Link>.
          Faculty accounts are created by the department admin.
        </>
      }
    >
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        <Field label="Full name" name="name" autoComplete="name" required maxLength={120} />
        <Field label="College email" name="email" type="email" autoComplete="email" required />
        <Field label="Password" name="password" type="password" autoComplete="new-password" required minLength={10} hint="At least 10 characters." />
        <Field label="USN (optional)" name="usn" autoComplete="off" maxLength={20} hint="Only used inside the college; never sent to the AI service." />
        <FormError message={error} />
        <Button type="submit" className="w-full" disabled={busy}>
          {busy ? "Creating account…" : "Create account"}
        </Button>
      </form>
    </AuthLayout>
  );
}
