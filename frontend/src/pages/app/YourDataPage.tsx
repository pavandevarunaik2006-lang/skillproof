import { useState } from "react";
import { useNavigate } from "react-router";
import { AppLayout, Section, errorText } from "../../components/AppLayout";
import { Button, useToast } from "../../design";
import { useAuth } from "../../lib/auth";
import { useDeleteData } from "../../lib/review";
import { FormError } from "../auth/AuthLayout";

const WORD = "DELETE";

/** FR-AC-3 / NFR-1: a student deletes everything SkillProof holds about them, then is signed out. */
export default function YourDataPage() {
  const remove = useDeleteData();
  const { signOut } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [typed, setTyped] = useState("");

  return (
    <AppLayout studentOnly requireConsent={false} title="Your data" intro="What SkillProof keeps about you, and how to remove all of it.">
      <Section title="What we keep">
        <ul className="list-disc space-y-1 pl-5 text-sm text-muted">
          <li>Your account (name, email, USN) and your consent record.</li>
          <li>Your GitHub connection (the token is encrypted) and copies of the repositories you chose.</li>
          <li>Uploaded certificates and reports, your claims, evidence, viva answers, modify-task changes and verdicts.</li>
          <li>Only a pseudonymous ID and your code or answer text are ever sent to the language model.</li>
        </ul>
      </Section>
      <Section
        title="Delete all my data"
        description="This removes everything listed above and your account. It cannot be undone. The audit log keeps one entry saying that an account was deleted, with no name or ID."
      >
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            remove.mutate(typed, {
              onSuccess: () => {
                signOut();
                toast("Your data has been deleted and you have been signed out.", "success");
                navigate("/", { replace: true });
              },
            });
          }}
        >
          <label className="flex flex-col gap-1 text-sm">
            Type {WORD} to confirm
            <input value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off"
              className="w-60 rounded-md border border-glass-border bg-bg p-2 font-mono" />
          </label>
          <FormError message={remove.error ? errorText(remove.error) : null} />
          <Button type="submit" disabled={typed !== WORD || remove.isPending}>
            {remove.isPending ? "Deleting…" : "Delete all my data"}
          </Button>
        </form>
      </Section>
    </AppLayout>
  );
}
