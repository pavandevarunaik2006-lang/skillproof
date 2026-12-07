import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Navigate, useNavigate } from "react-router";
import { Button, useToast } from "../../design";
import { api, type ConsentStatus } from "../../lib/api";
import { useAuth } from "../../lib/auth";
import { AuthLayout, FormError } from "./AuthLayout";

/** FR-AC-2 / NFR-1: purpose stated, versioned, explicit. Nothing is collected before this. */
export default function ConsentPage() {
  const { me, loading } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [agreed, setAgreed] = useState(false);

  const status = useQuery({
    queryKey: ["consent"],
    queryFn: () => api<ConsentStatus>("/consents/current"),
    enabled: me?.user.role === "STUDENT",
  });

  const grant = useMutation({
    mutationFn: (version: string) => api("/consents", { method: "POST", body: JSON.stringify({ version }) }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["me"] });
      toast("Consent recorded. You can withdraw it at any time.", "success");
      navigate("/app");
    },
  });

  if (!loading && !me) return <Navigate to="/signin" replace />;

  return (
    <AuthLayout title="Before we look at any of your code" intro={status.data && <>Consent version {status.data.version}</>}>
      <div className="space-y-4 text-sm text-muted">
        <p className="text-text">SkillProof needs your permission to:</p>
        <ul className="list-disc space-y-1.5 pl-5">
          <li>read the GitHub repositories you choose, with read-only access;</li>
          <li>analyse that code for evidence of the skills you claim;</li>
          <li>store your viva answers and the results;</li>
          <li>send code snippets and your answers, under a pseudonymous ID, to a language model that grades one answer at a time.</li>
        </ul>
        <p>
          The purpose is to give you an evidence-based verdict for each claimed skill, reviewed by faculty. Your name,
          email and USN are never sent to the language model. Nothing is shared outside the college without your
          opt-in. You can withdraw consent or delete all your data at any time.
        </p>
      </div>
      <label className="mt-6 flex items-start gap-3 text-sm text-text">
        <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} className="mt-0.5 size-4 accent-(--sp-cyan)" />
        I have read this and agree to SkillProof using my data for these purposes.
      </label>
      <div className="mt-4">
        <FormError message={grant.error ? grant.error.message : null} />
      </div>
      <Button className="mt-4 w-full" disabled={!agreed || !status.data || grant.isPending} onClick={() => status.data && grant.mutate(status.data.version)}>
        {grant.isPending ? "Saving…" : "Give consent"}
      </Button>
      <Button variant="ghost" className="mt-2 w-full" onClick={() => navigate("/app")}>
        Not now
      </Button>
    </AuthLayout>
  );
}
