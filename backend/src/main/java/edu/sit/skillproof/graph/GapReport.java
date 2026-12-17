package edu.sit.skillproof.graph;

import edu.sit.skillproof.claim.Claim;
import edu.sit.skillproof.scoring.ScoringResult;

import java.util.ArrayList;
import java.util.Collection;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * FR-TB-1: compares a role's required skills with the student's claims and orders the gaps by the
 * SkillGraph's prerequisite edges, so foundations come first. Pure and table-tested.
 * "No evidence" is its own status and never means the student lacks the skill (principle 3).
 */
public final class GapReport {

    /** Why a required skill is, or is not, covered. */
    public enum Status {
        /** Supported at or above the role's level. */
        MET,
        /** Supported, but the claim is at a lower level than the role asks for. */
        BELOW_LEVEL,
        /** Assessed as weak. */
        WEAK,
        /** Assessed, but not enough evidence yet (INSUFFICIENT): neutral, not "false". */
        NO_EVIDENCE,
        /** Claimed, not assessed yet. */
        NOT_ASSESSED,
        /** No claim for this skill. */
        NOT_CLAIMED
    }

    public record Required(long skillId, String code, String name, Claim.Level minLevel) {
    }

    /** The student's claim for a skill; {@code shownState} is null before ClaimCheck. */
    public record ClaimState(long claimId, Claim.Level claimedLevel, ScoringResult.State shownState) {
    }

    /** {@code waitsFor}: codes of other gaps in this role that come before this one in the graph. */
    public record Item(long skillId, String code, String name, Claim.Level minLevel, Status status, Long claimId,
                       int depth, List<String> waitsFor) {
    }

    public record Edge(long fromSkillId, long toSkillId) {
    }

    private GapReport() {
    }

    public static Status status(Claim.Level required, ClaimState claim) {
        if (claim == null) {
            return Status.NOT_CLAIMED;
        }
        if (claim.shownState() == null) {
            return Status.NOT_ASSESSED;
        }
        return switch (claim.shownState()) {
            case SUPPORTED -> claim.claimedLevel().compareTo(required) >= 0 ? Status.MET : Status.BELOW_LEVEL;
            case WEAK -> Status.WEAK;
            case INSUFFICIENT -> Status.NO_EVIDENCE;
        };
    }

    /**
     * Every required skill with its status, ordered by prerequisite depth (foundations first), then
     * by name. Met skills are included so the page can show them; callers filter if needed.
     */
    public static List<Item> build(Collection<Required> required, Map<Long, ClaimState> claimsBySkill,
                                   Collection<Edge> prerequisites) {
        Map<Long, List<Long>> parents = new HashMap<>();
        for (Edge e : prerequisites) {
            parents.computeIfAbsent(e.toSkillId(), k -> new ArrayList<>()).add(e.fromSkillId());
        }
        Map<Long, Integer> depthMemo = new HashMap<>();
        Map<Long, Status> statusById = new HashMap<>();
        Map<Long, String> codeById = new HashMap<>();
        for (Required r : required) {
            statusById.put(r.skillId(), status(r.minLevel(), claimsBySkill.get(r.skillId())));
            codeById.put(r.skillId(), r.code());
        }

        List<Item> items = new ArrayList<>();
        for (Required r : required) {
            Status status = statusById.get(r.skillId());
            List<String> waitsFor = new ArrayList<>();
            if (status != Status.MET) {
                for (long ancestor : ancestors(r.skillId(), parents)) {
                    Status other = statusById.get(ancestor);
                    if (other != null && other != Status.MET) {
                        waitsFor.add(codeById.get(ancestor));
                    }
                }
                waitsFor.sort(Comparator.naturalOrder());
            }
            ClaimState claim = claimsBySkill.get(r.skillId());
            items.add(new Item(r.skillId(), r.code(), r.name(), r.minLevel(), status,
                    claim == null ? null : claim.claimId(), depth(r.skillId(), parents, depthMemo, new HashSet<>()),
                    List.copyOf(waitsFor)));
        }
        items.sort(Comparator.comparingInt(Item::depth).thenComparing(Item::name).thenComparing(Item::code));
        return items;
    }

    /** Length of the longest prerequisite chain leading to the skill (0 for a foundation). */
    static int depth(long skillId, Map<Long, List<Long>> parents, Map<Long, Integer> memo, Set<Long> onPath) {
        Integer known = memo.get(skillId);
        if (known != null) {
            return known;
        }
        if (!onPath.add(skillId)) {
            throw new IllegalStateException("Prerequisite cycle through skill " + skillId);
        }
        int depth = 0;
        for (long parent : parents.getOrDefault(skillId, List.of())) {
            depth = Math.max(depth, 1 + depth(parent, parents, memo, onPath));
        }
        onPath.remove(skillId);
        memo.put(skillId, depth);
        return depth;
    }

    private static Set<Long> ancestors(long skillId, Map<Long, List<Long>> parents) {
        Set<Long> seen = new LinkedHashSet<>();
        List<Long> stack = new ArrayList<>(parents.getOrDefault(skillId, List.of()));
        while (!stack.isEmpty()) {
            long next = stack.remove(stack.size() - 1);
            if (seen.add(next)) {
                stack.addAll(parents.getOrDefault(next, List.of()));
            }
        }
        return seen;
    }
}
