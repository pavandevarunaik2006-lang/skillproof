import { useState } from "react";
import { useNavigate } from "react-router";
import { AppLayout, Section, errorText } from "../../components/AppLayout";
import { Button, Input, Label, useToast } from "../../design";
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
        <ul className="max-w-prose list-disc space-y-1.5 pl-5 text-base">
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
          <div>
            <Label htmlFor="delete-confirm">Type {WORD} to confirm</Label>
            <Input id="delete-confirm" className="mt-1 w-60 font-mono" value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" />
          </div>
          <FormError message={remove.error ? errorText(remove.error) : null} />
          <Button type="submit" variant="danger" disabled={typed !== WORD || remove.isPending}>
            {remove.isPending ? "Deleting…" : "Delete all my data"}
          </Button>
        </form>
      </Section>
    </AppLayout>
  );
}
