package edu.sit.skillproof.graph;

import static edu.sit.skillproof.claim.Claim.Level.ADVANCED;
import static edu.sit.skillproof.claim.Claim.Level.BEGINNER;
import static edu.sit.skillproof.claim.Claim.Level.INTERMEDIATE;
import static edu.sit.skillproof.graph.GapReport.Status.BELOW_LEVEL;
import static edu.sit.skillproof.graph.GapReport.Status.MET;
import static edu.sit.skillproof.graph.GapReport.Status.NOT_ASSESSED;
import static edu.sit.skillproof.graph.GapReport.Status.NOT_CLAIMED;
import static edu.sit.skillproof.graph.GapReport.Status.NO_EVIDENCE;
import static edu.sit.skillproof.graph.GapReport.Status.WEAK;
import static edu.sit.skillproof.scoring.ScoringResult.State.INSUFFICIENT;
import static edu.sit.skillproof.scoring.ScoringResult.State.SUPPORTED;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import edu.sit.skillproof.claim.Claim;
import edu.sit.skillproof.scoring.ScoringResult;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Stream;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;

class GapReportTest {

    static Stream<Arguments> statuses() {
        return Stream.of(
                Arguments.of("no claim", BEGINNER, null, null, NOT_CLAIMED),
                Arguments.of("claimed, no verdict yet", BEGINNER, BEGINNER, null, NOT_ASSESSED),
                Arguments.of("insufficient is neutral, not missing", BEGINNER, ADVANCED, INSUFFICIENT, NO_EVIDENCE),
                Arguments.of("weak", BEGINNER, INTERMEDIATE, ScoringResult.State.WEAK, WEAK),
                Arguments.of("supported at the same level", INTERMEDIATE, INTERMEDIATE, SUPPORTED, MET),
                Arguments.of("supported above the level", BEGINNER, ADVANCED, SUPPORTED, MET),
                Arguments.of("supported below the level", ADVANCED, INTERMEDIATE, SUPPORTED, BELOW_LEVEL));
    }

    @ParameterizedTest(name = "{0}")
    @MethodSource("statuses")
    void statusComparesTheClaimWithTheRole(String name, Claim.Level required, Claim.Level claimed,
                                           ScoringResult.State shown, GapReport.Status expected) {
        GapReport.ClaimState claim = claimed == null ? null : new GapReport.ClaimState(1L, claimed, shown);
        assertThat(GapReport.status(required, claim)).isEqualTo(expected);
    }

    // Skills: 1 html-css, 2 javascript, 3 react, 4 react-hooks, 5 git (unconnected)
    private static final List<GapReport.Edge> EDGES = List.of(
            new GapReport.Edge(1, 2), new GapReport.Edge(2, 3), new GapReport.Edge(1, 3), new GapReport.Edge(3, 4));

    private static List<GapReport.Required> role() {
        return List.of(
                new GapReport.Required(4, "react-hooks", "React Hooks", INTERMEDIATE),
                new GapReport.Required(5, "git", "Git", BEGINNER),
                new GapReport.Required(3, "react", "React", INTERMEDIATE),
                new GapReport.Required(1, "html-css", "HTML and CSS", BEGINNER),
                new GapReport.Required(2, "javascript", "JavaScript", INTERMEDIATE));
    }

    @Test
    void foundationsComeFirstByLongestPrerequisiteChain() {
        List<GapReport.Item> items = GapReport.build(role(), Map.of(), EDGES);

        assertThat(items).extracting(GapReport.Item::code)
                .containsExactly("git", "html-css", "javascript", "react", "react-hooks");
        assertThat(items).extracting(GapReport.Item::depth).containsExactly(0, 0, 1, 2, 3);
    }

    @Test
    void aGapWaitsForEveryUnmetPrerequisiteInTheRoleEvenIndirectOnes() {
        Map<Long, GapReport.ClaimState> claims = new HashMap<>();
        claims.put(1L, new GapReport.ClaimState(11, ADVANCED, SUPPORTED)); // html-css met

        List<GapReport.Item> items = GapReport.build(role(), claims, EDGES);
        GapReport.Item hooks = items.stream().filter(i -> i.code().equals("react-hooks")).findFirst().orElseThrow();
        GapReport.Item html = items.stream().filter(i -> i.code().equals("html-css")).findFirst().orElseThrow();

        assertThat(hooks.waitsFor()).containsExactly("javascript", "react");
        assertThat(html.status()).isEqualTo(MET);
        assertThat(html.waitsFor()).isEmpty();
        assertThat(html.claimId()).isEqualTo(11L);
    }

    @Test
    void prerequisitesOutsideTheRoleOrderButDoNotBlock() {
        // Only react-hooks is required; its prerequisites still give it depth 3.
        List<GapReport.Item> items = GapReport.build(
                List.of(new GapReport.Required(4, "react-hooks", "React Hooks", BEGINNER)), Map.of(), EDGES);

        assertThat(items.get(0).depth()).isEqualTo(3);
        assertThat(items.get(0).waitsFor()).isEmpty();
    }

    @Test
    void aCycleIsRejectedRatherThanLoopingForever() {
        List<GapReport.Edge> cycle = List.of(new GapReport.Edge(1, 2), new GapReport.Edge(2, 1));
        assertThatThrownBy(() -> GapReport.build(role(), Map.of(), cycle))
                .isInstanceOf(IllegalStateException.class).hasMessageContaining("cycle");
    }
}
