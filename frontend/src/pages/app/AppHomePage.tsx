import { Navigate } from "react-router";
import { SiteHeader } from "../../components/SiteHeader";
import { Badge, Button, ButtonLink, Card } from "../../design";
import { useAuth } from "../../lib/auth";

/** Signed-in home. Claims, evidence and vivas arrive in M1–M3; M0 shows account and consent state. */
export default function AppHomePage() {
  const { me, loading, signOut } = useAuth();
  if (loading) return <p className="p-8 text-muted">Loading…</p>;
  if (!me) return <Navigate to="/signin" replace />;

  const isStudent = me.user.role === "STUDENT";
  return (
    <>
      <SiteHeader />
      <main id="main" className="mx-auto max-w-4xl px-5 py-12">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold">Hello, {me.user.name}</h1>
            <p className="mt-1 text-muted">
              Signed in as {me.user.email} <Badge className="ml-2">{me.user.role.toLowerCase()}</Badge>
            </p>
          </div>
          <Button variant="secondary" onClick={signOut}>Sign out</Button>
        </div>

        {isStudent && (
          <Card className="mt-8">
            <h2 className="text-lg font-bold">Consent</h2>
            {me.consentGranted ? (
              <p className="mt-2 text-muted">
                You have given consent (version {me.consentVersion}). You can connect GitHub once that arrives in the
                next milestone.
              </p>
            ) : (
              <div className="mt-2 flex flex-wrap items-center justify-between gap-4">
                <p className="text-muted">SkillProof will not read any code until you give consent.</p>
                <ButtonLink to="/consent">Review consent</ButtonLink>
              </div>
            )}
          </Card>
        )}

        <Card className="mt-6">
          <h2 className="text-lg font-bold">Coming next</h2>
          <p className="mt-2 text-muted">
            {isStudent
              ? "Claims, GitHub evidence, CodeViva and your EvidenceCards appear here as each milestone lands."
              : "The faculty review queue and double-marking appear here in milestone M3."}
          </p>
        </Card>
      </main>
    </>
  );
}
