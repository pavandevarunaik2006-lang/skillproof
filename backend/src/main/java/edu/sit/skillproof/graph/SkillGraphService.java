package edu.sit.skillproof.graph;

import edu.sit.skillproof.claim.Claim;
import edu.sit.skillproof.claim.ClaimRepository;
import edu.sit.skillproof.common.ApiExceptionHandler.ApiException;
import edu.sit.skillproof.review.Review;
import edu.sit.skillproof.review.ReviewRepository;
import edu.sit.skillproof.scoring.ScoringResult;
import edu.sit.skillproof.scoring.Verdict;
import edu.sit.skillproof.scoring.VerdictRepository;
import edu.sit.skillproof.skill.Skill;
import edu.sit.skillproof.skill.SkillRepository;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.function.Function;
import java.util.stream.Collectors;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * SkillGraph (FR-SG-1) and the TaskBridge gap report (FR-TB-1). A node's colour is the state the
 * EvidenceCard shows: the faculty decision if there is one, else the system verdict (D40).
 */
@Service
public class SkillGraphService {

    private final SkillRepository skills;
    private final SkillEdgeRepository edges;
    private final RoleProfileRepository roles;
    private final RoleSkillRepository roleSkills;
    private final ClaimRepository claims;
    private final VerdictRepository verdicts;
    private final ReviewRepository reviews;
    private final TransactionTemplate transactions;

    public SkillGraphService(SkillRepository skills, SkillEdgeRepository edges, RoleProfileRepository roles,
                             RoleSkillRepository roleSkills, ClaimRepository claims, VerdictRepository verdicts,
                             ReviewRepository reviews, TransactionTemplate transactions) {
        this.skills = skills;
        this.edges = edges;
        this.roles = roles;
        this.roleSkills = roleSkills;
        this.claims = claims;
        this.verdicts = verdicts;
        this.reviews = reviews;
        this.transactions = transactions;
    }

    /** {@code state}: SUPPORTED, WEAK or INSUFFICIENT; NOT_ASSESSED for a claim without a verdict; null if unclaimed. */
    public record Node(long id, String code, String name, String category, String state, Long claimId,
                       Claim.Level claimedLevel) {
    }

    public record EdgeView(long from, long to, SkillEdge.Type type) {
    }

    public record Graph(List<Node> nodes, List<EdgeView> edges) {
    }

    public record RoleView(String code, String name, String language, int skillCount) {
    }

    public record Gap(String roleCode, String roleName, String language, int met, int total,
                      List<GapReport.Item> items) {
    }

    public Graph graph(Long studentId) {
        return transactions.execute(status -> {
            Map<Long, GapReport.ClaimState> states = studentId == null ? Map.of() : claimStates(studentId);
            List<Node> nodes = skills.findAllByOrderByCategoryAscNameAsc().stream().map(s -> {
                GapReport.ClaimState c = states.get(s.getId());
                String state = c == null ? null : c.shownState() == null ? "NOT_ASSESSED" : c.shownState().name();
                return new Node(s.getId(), s.getCode(), s.getName(), s.getCategory(), state,
                        c == null ? null : c.claimId(), c == null ? null : c.claimedLevel());
            }).toList();
            List<EdgeView> edgeViews = edges.findAll().stream()
                    .map(e -> new EdgeView(e.getFromSkillId(), e.getToSkillId(), e.getType()))
                    .sorted((a, b) -> a.from() != b.from() ? Long.compare(a.from(), b.from()) : Long.compare(a.to(), b.to()))
                    .toList();
            return new Graph(nodes, edgeViews);
        });
    }

    public List<RoleView> roles() {
        return roles.findAllByOrderByNameAsc().stream()
                .map(r -> new RoleView(r.getCode(), r.getName(), r.getLanguage(), roleSkills.findByRoleId(r.getId()).size()))
                .toList();
    }

    public RoleProfile role(String roleCode) {
        return roles.findByCode(roleCode).orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "role-not-found",
                "Role not found", "No role profile " + roleCode + "."));
    }

    public Gap gap(long studentId, String roleCode) {
        return transactions.execute(status -> {
            RoleProfile role = role(roleCode);
            Map<Long, Skill> skillById = skills.findAll().stream().collect(Collectors.toMap(Skill::getId, Function.identity()));
            List<GapReport.Required> required = roleSkills.findByRoleId(role.getId()).stream().map(rs -> {
                Skill s = skillById.get(rs.getSkillId());
                return new GapReport.Required(s.getId(), s.getCode(), s.getName(), rs.getMinLevel());
            }).toList();
            List<GapReport.Edge> prerequisites = edges.findAll().stream()
                    .filter(e -> e.getType() == SkillEdge.Type.PREREQUISITE)
                    .map(e -> new GapReport.Edge(e.getFromSkillId(), e.getToSkillId())).toList();
            List<GapReport.Item> items = GapReport.build(required, claimStates(studentId), prerequisites);
            int met = (int) items.stream().filter(i -> i.status() == GapReport.Status.MET).count();
            return new Gap(role.getCode(), role.getName(), role.getLanguage(), met, items.size(), items);
        });
    }

    /** The student's claims by skill, with the state the EvidenceCard shows. Must run in a transaction. */
    Map<Long, GapReport.ClaimState> claimStates(long studentId) {
        Map<Long, GapReport.ClaimState> out = new HashMap<>();
        for (Claim claim : claims.findByUserIdOrderByCreatedAtDesc(studentId)) {
            Optional<Verdict> latest = verdicts.findFirstByClaimIdOrderByComputedAtDescIdDesc(claim.getId());
            ScoringResult.State shown = latest.map(v -> reviews.findFirstByVerdictIdOrderByCreatedAtDescIdDesc(v.getId())
                    .map(Review::getNewState).orElse(v.getState())).orElse(null);
            out.putIfAbsent(claim.getSkillId(), new GapReport.ClaimState(claim.getId(), claim.getClaimedLevel(), shown));
        }
        return out;
    }
}
