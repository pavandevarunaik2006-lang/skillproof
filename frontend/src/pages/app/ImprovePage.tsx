import { AppLayout, errorText } from "../../components/AppLayout";
import { claimStates } from "../../components/ClaimsTable";
import { SuggestionRow } from "../../components/SuggestionRow";
import { ButtonLink, EmptyState, ErrorNote, Loading, Panel } from "../../design";
import { suggestionsFor } from "../../lib/grow";
import { useClaims } from "../../lib/intake";
import { useMyBadges, useSkillGraph } from "../../lib/m4";


/** D64: what to do next for each claimed skill, worked out from its real evidence. */
export default function ImprovePage() {
  const claims = useClaims();
  const graph = useSkillGraph();
  const badges = useMyBadges();
  const loading = claims.isLoading || graph.isLoading || badges.isLoading;
  const error = claims.error ?? graph.error;
  const list =
    claims.data && graph.data
      ? suggestionsFor(claims.data, claimStates(graph.data.nodes), graph.data, badges.data ?? [])
      : [];

  return (
    <AppLayout
      studentOnly
      title="Improve your skills"
      intro="Next steps for each skill you claimed, worked out from what your evidence shows today. Unfinished claims come first, then new skills to learn."
    >
      {error ? (
        <ErrorNote message={errorText(error)} />
      ) : loading ? (
        <Loading />
      ) : list.length === 0 ? (
        <Panel title="Suggestions">
          <EmptyState
            title={claims.data?.length ? "Nothing to suggest right now" : "Claim a skill to get suggestions"}
            actions={<ButtonLink size="sm" to="/app/claims">{claims.data?.length ? "See your claims" : "Claim a skill"}</ButtonLink>}
          >
            {claims.data?.length
              ? "Every claim is either Supported and shared, or with faculty for review."
              : "Suggestions come from your claims and their evidence."}
          </EmptyState>
        </Panel>
      ) : (
        <Panel flush title={`${list.length} ${list.length === 1 ? "suggestion" : "suggestions"}`} description="Each one says why it is here and links to where you can act on it.">
          <ol className="divide-y divide-line">
            {list.map((s) => (
              <SuggestionRow key={s.key} suggestion={s} />
            ))}
          </ol>
        </Panel>
      )}
    </AppLayout>
  );
}
