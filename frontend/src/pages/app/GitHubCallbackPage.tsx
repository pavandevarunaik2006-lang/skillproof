import { useEffect, useRef } from "react";
import { Navigate, useNavigate, useSearchParams } from "react-router";
import { AppLayout, errorText } from "../../components/AppLayout";
import { ButtonLink } from "../../design";
import { useAuth } from "../../lib/auth";
import { useIntakeMutations } from "../../lib/intake";
import { FormError } from "../auth/AuthLayout";

/**
 * GitHub sends the student back here after installing or authorising the App. The SPA posts
 * the one-time code and signed state to the backend with the student's JWT (D29).
 */
export default function GitHubCallbackPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { me } = useAuth();
  const { completeGitHub } = useIntakeMutations();
  const sent = useRef(false);
  const code = params.get("code");
  const state = params.get("state");

  useEffect(() => {
    // The code is single-use: never post it twice (React StrictMode runs effects twice in dev).
    if (!me || !code || !state || sent.current) return;
    sent.current = true;
    completeGitHub.mutate({ code, state }, { onSuccess: () => navigate("/app/evidence", { replace: true }) });
  }, [me, code, state, completeGitHub, navigate]);

  // Repository changes on GitHub without a new sign-in come back without a code.
  if (!code || !state) return <Navigate to="/app/evidence" replace />;

  return (
    <AppLayout studentOnly title="Connecting GitHub">
      {completeGitHub.error ? (
        <div className="space-y-4">
          <FormError message={errorText(completeGitHub.error)} />
          <ButtonLink to="/app/evidence" variant="secondary">Back to evidence</ButtonLink>
        </div>
      ) : (
        <p role="status" className="text-muted">Finishing the connection…</p>
      )}
    </AppLayout>
  );
}
