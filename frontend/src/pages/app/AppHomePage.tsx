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
            <li>Take an assessed viva, then read your EvidenceCard on the claim page.</li>
          </ol>
          <div className="mt-4 flex flex-wrap gap-3">
            <ButtonLink to="/app/evidence">Add evidence</ButtonLink>
            <ButtonLink to="/app/claims" variant="secondary">Claim skills</ButtonLink>
          </div>
        </Card>
      )}

      {!isStudent && (
        <Card>
          <h2 className="text-lg font-bold">Faculty work</h2>
          <p className="mt-2 text-muted">
            Review flagged EvidenceCards and students' requests for review, and mark answers blind for the agreement study.
          </p>
          <div className="mt-4 flex flex-wrap gap-3">
            <ButtonLink to="/app/review">Open the review queue</ButtonLink>
            <ButtonLink to="/app/marking" variant="secondary">Double-marking</ButtonLink>
          </div>
        </Card>
      )}
    </>
  );
}
