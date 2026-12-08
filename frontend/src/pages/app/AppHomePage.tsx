import { AppLayout } from "../../components/AppLayout";
import { Badge, Button, ButtonLink, Card } from "../../design";
import { useAuth } from "../../lib/auth";

/** Signed-in home: account and consent state, and the next step for a student. */
export default function AppHomePage() {
  const { me, signOut } = useAuth();
  return (
    <AppLayout title={me ? `Hello, ${me.user.name}` : "Hello"}>
      {me && <HomeContent />}
      <Button variant="secondary" onClick={signOut}>Sign out</Button>
    </AppLayout>
  );
}

function HomeContent() {
  const { me } = useAuth();
  if (!me) return null;
  const isStudent = me.user.role === "STUDENT";
  return (
    <>
      <p className="text-muted">
        Signed in as {me.user.email} <Badge className="ml-2">{me.user.role.toLowerCase()}</Badge>
      </p>

      {isStudent && (
        <Card>
          <h2 className="text-lg font-bold">Consent</h2>
          {me.consentGranted ? (
            <p className="mt-2 text-muted">You have given consent (version {me.consentVersion}).</p>
          ) : (
            <div className="mt-2 flex flex-wrap items-center justify-between gap-4">
              <p className="text-muted">SkillProof will not read any code until you give consent.</p>
              <ButtonLink to="/consent">Review consent</ButtonLink>
            </div>
          )}
        </Card>
      )}

      {isStudent && me.consentGranted && (
        <Card>
          <h2 className="text-lg font-bold">Next steps</h2>
          <ol className="mt-3 list-decimal space-y-1.5 pl-5 text-muted">
            <li>Connect GitHub and choose repositories, or upload certificates and reports.</li>
            <li>Claim the skills you want verified.</li>
            <li>Run ClaimCheck on each claim to see the evidence found.</li>
          </ol>
          <div className="mt-4 flex flex-wrap gap-3">
            <ButtonLink to="/app/evidence">Add evidence</ButtonLink>
            <ButtonLink to="/app/claims" variant="secondary">Claim skills</ButtonLink>
          </div>
        </Card>
      )}

      {!isStudent && (
        <Card>
          <h2 className="text-lg font-bold">Coming next</h2>
          <p className="mt-2 text-muted">The faculty review queue and double-marking arrive in milestone M3.</p>
        </Card>
      )}
    </>
  );
}
