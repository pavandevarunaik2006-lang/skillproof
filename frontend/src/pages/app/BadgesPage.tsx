import { useState } from "react";
import { Link, useNavigate } from "react-router";
import { Copy, ExternalLink } from "lucide-react";
import { AppLayout, errorText } from "../../components/AppLayout";
import { Badge, Button, ChoiceRow, EmptyState, Modal, Panel, useToast } from "../../design";
import {
  BADGE_STATUS_TEXT,
  RECHECK_TEXT,
  useLiveProofMutations,
  useMyBadges,
  useSkillGraph,
  type MyBadge,
  type RequestView,
} from "../../lib/m4";
import { Field, FormError } from "../auth/AuthLayout";

export const badgeUrl = (slug: string) => `${window.location.origin}/badge/${slug}`;

/**
 * FR-LP-1, FR-LP-2: publish a LiveProof badge for a Supported skill, and answer re-check requests.
 * A re-check happens only if you accept it; declining is always allowed and is shown as declined.
 */
export default function BadgesPage() {
  const badges = useMyBadges();
  return (
    <AppLayout
      studentOnly
      title="LiveProof badges"
      intro="A badge is a public link to a summary of your evidence for one Supported skill. It never shows your code, file names or email."
    >
      {badges.error && <FormError message={errorText(badges.error)} />}
      {badges.data?.map((badge) => <BadgeCard key={badge.id} badge={badge} />)}
      <NewBadge badges={badges.data ?? []} />
    </AppLayout>
  );
}

function NewBadge({ badges }: { badges: MyBadge[] }) {
  const graph = useSkillGraph();
  const { create } = useLiveProofMutations();
  const toast = useToast();
  const [claimId, setClaimId] = useState<number | null>(null);
  const [name, setName] = useState("");
  const withBadge = new Set(badges.filter((b) => b.stillCurrent).map((b) => b.claimId));
  const supported = (graph.data?.nodes ?? []).filter((n) => n.state === "SUPPORTED" && n.claimId && !withBadge.has(n.claimId));

  return (
    <Panel title="New badge" description="Badges can be made only for skills whose EvidenceCard shows Supported.">
      {supported.length === 0 ? (
        <EmptyState title="No Supported skill without a badge right now" className="px-0 py-2">
          When an EvidenceCard shows Supported, you can publish a badge for it here.
        </EmptyState>
      ) : (
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (claimId)
              create.mutate({ claimId, holderName: name }, { onSuccess: () => toast("Badge published.", "success") });
          }}
        >
          <fieldset>
            <legend className="text-sm font-medium">Skill</legend>
            <div className="mt-2 grid gap-2 sm:grid-cols-3">
              {supported.map((n) => (
                <ChoiceRow key={n.id} type="radio" name="badge-skill" checked={claimId === n.claimId} onChange={() => setClaimId(n.claimId)}>
                  {n.name}
                </ChoiceRow>
              ))}
            </div>
          </fieldset>
          <Field
            name="holder-name"
            label="Name to show (optional)"
            hint="Leave blank to show no name. Your email is never shown."
            value={name}
            maxLength={120}
            onChange={(e) => setName(e.target.value)}
          />
          <FormError message={create.error ? errorText(create.error) : null} />
          <Button type="submit" disabled={!claimId || create.isPending}>Publish badge</Button>
        </form>
      )}
    </Panel>
  );
}

function BadgeCard({ badge }: { badge: MyBadge }) {
  const { remove } = useLiveProofMutations();
  const [confirm, setConfirm] = useState(false);
  const toast = useToast();
  const url = badgeUrl(badge.slug);
  const open = badge.requests.filter((r) => r.status === "PENDING" || r.status === "ACCEPTED");
  const closed = badge.requests.filter((r) => r.status === "DECLINED" || r.status === "COMPLETED");

  return (
    <Panel
      title={badge.skillName}
      description={
        <span className="flex flex-wrap items-center gap-2">
          <Badge tone={badge.status === "RE_VERIFIED" || badge.status === "ACTIVE" ? "supported" : "neutral"}>
            {BADGE_STATUS_TEXT[badge.status]}
          </Badge>
          <span>Issued {new Date(badge.issuedAt).toLocaleDateString()}</span>
          {!badge.stillCurrent && <span>Your EvidenceCard has changed since this badge was made.</span>}
        </span>
      }
      actions={<Button variant="danger" size="sm" onClick={() => setConfirm(true)}>Delete badge</Button>}
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="min-w-0 flex-1 truncate rounded-sm border border-line bg-surface-2 px-3 py-1.5 font-mono text-sm" title={url}>{url}</span>
        <Button
          variant="secondary"
          size="sm"
          icon={<Copy aria-hidden="true" />}
          onClick={() => navigator.clipboard?.writeText(url).then(() => toast("Link copied.", "success"))}
        >
          Copy link
        </Button>
        <Link to={`/badge/${badge.slug}`} className="inline-flex h-8 items-center gap-1.5 rounded-sm px-3 text-sm font-medium text-accent hover:bg-surface-2">
          <ExternalLink aria-hidden="true" className="size-4" />
          View public page
        </Link>
      </div>

      <h3 className="mt-6 text-base font-semibold">Re-check requests</h3>
      {open.length === 0 && closed.length === 0 && (
        <p className="mt-1 text-sm text-muted">None yet. People who open the link can ask you to take a short new viva.</p>
      )}
      <ul className="mt-2 space-y-2">
        {open.map((r) => <OpenRequest key={r.id} request={r} />)}
        {closed.map((r) => (
          <li key={r.id} className="border-t border-line pt-2 text-sm text-muted">
            {new Date(r.requestedAt).toLocaleDateString()}: {r.result ? RECHECK_TEXT[r.result] : r.status}
            {r.requesterEmail && <> (asked by {r.requesterEmail})</>}
          </li>
        ))}
      </ul>

      <Modal
        open={confirm}
        onClose={() => setConfirm(false)}
        title="Delete this badge?"
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirm(false)}>Keep it</Button>
            <Button onClick={() => remove.mutate(badge.id, { onSuccess: () => setConfirm(false) })} disabled={remove.isPending}>
              Delete badge
            </Button>
          </>
        }
      >
        <p>The public link will stop working and its re-check history is removed. Your EvidenceCard is not changed.</p>
      </Modal>
    </Panel>
  );
}

function OpenRequest({ request }: { request: RequestView }) {
  const { accept, decline } = useLiveProofMutations();
  const navigate = useNavigate();
  const error = accept.error ?? decline.error;

  if (request.status === "ACCEPTED") {
    return (
      <li className="rounded-sm border border-line bg-surface-2 p-3 text-sm">
        Accepted. {request.sessionId && <Link to={`/app/viva/${request.sessionId}`} className="sp-link">Open the re-check viva</Link>}
      </li>
    );
  }
  return (
    <li>
      <div className="space-y-3 rounded-sm border border-accent/40 bg-accent-soft p-3 text-base">
        <p>
          <strong>{request.requesterEmail ?? "Someone"}</strong> asked on {new Date(request.requestedAt).toLocaleDateString()} for
          a re-check: a short new viva (about 3 questions and one small code change, 5 to 7 minutes). The result is shown on
          the badge as re-verified or not re-verified. It never changes your EvidenceCard.
        </p>
        <FormError message={error ? errorText(error) : null} />
        <div className="flex gap-2">
          <Button
            size="sm"
            disabled={accept.isPending || decline.isPending}
            onClick={() => accept.mutate(request.id, { onSuccess: (r) => navigate(`/app/viva/${r.sessionId}`) })}
          >
            Accept and start
          </Button>
          <Button size="sm" variant="secondary" disabled={accept.isPending || decline.isPending} onClick={() => decline.mutate(request.id)}>
            Decline
          </Button>
        </div>
      </div>
    </li>
  );
}
