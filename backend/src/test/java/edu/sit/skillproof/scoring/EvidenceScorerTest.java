package edu.sit.skillproof.scoring;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.within;

import edu.sit.skillproof.claim.Claim.Level;
import edu.sit.skillproof.scoring.ScoringInput.AnswerScore;
import edu.sit.skillproof.scoring.ScoringInput.ModifyOutcome;
import edu.sit.skillproof.scoring.ScoringResult.Observation;
import edu.sit.skillproof.scoring.ScoringResult.Reason;
import edu.sit.skillproof.scoring.ScoringResult.State;
import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;
import java.util.stream.Stream;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;

/**
 * FR-EC-1 / FR-EC-3, rules R1-R3 and F1-F3. Interval values come from SciPy
 * ({@code scipy.stats.beta.ppf(0.05 / 0.95, 1 + S, 1 + F)}), as D21 promised.
 */
class EvidenceScorerTest {

    static final ScoringProperties RULES = new ScoringProperties("rules-v1", new BigDecimal("0.50"),
            new BigDecimal("0.60"), new BigDecimal("0.70"), new BigDecimal("0.35"), 0.90);

    final EvidenceScorer scorer = new EvidenceScorer(RULES);

    /** Modify: "pass", "fail" or "-" (none, unavailable or not attempted). */
    static Stream<Arguments> cases() {
        return Stream.of(
                // case, level, code, viva scores, modify, point, low, high, state, needs review, ladder
                Arguments.of("A: D1 example", Level.INTERMEDIATE, 3, List.of(2, 2, 2), "pass",
                        0.75, 0.47930, 0.94662, State.WEAK, true, 5),
                Arguments.of("B: five perfect answers", Level.ADVANCED, 3, List.of(3, 3, 3, 3, 3), "pass",
                        0.90, 0.71687, 0.99432, State.SUPPORTED, false, 5),
                Arguments.of("C: code only", Level.BEGINNER, 2, List.of(), "-",
                        0.55556, 0.13283, 0.93231, State.INSUFFICIENT, false, 2),
                Arguments.of("D: no student-authored code", Level.BEGINNER, 1, List.of(3, 3, 3), "pass",
                        0.79167, 0.53175, 0.96593, State.INSUFFICIENT, false, 5),
                Arguments.of("E: weak answers, failed task", Level.BEGINNER, 3, List.of(1, 0, 1), "fail",
                        0.33333, 0.10105, 0.61548, State.WEAK, true, 3),
                Arguments.of("F: explained but failed task", Level.BEGINNER, 2, List.of(3, 3, 3), "fail",
                        0.58333, 0.30040, 0.84123, State.WEAK, true, 4),
                Arguments.of("G: five good answers, advanced", Level.ADVANCED, 3, List.of(2, 2, 2, 2, 2), "pass",
                        0.73333, 0.48858, 0.92297, State.WEAK, true, 5),
                Arguments.of("H: three perfect answers", Level.INTERMEDIATE, 3, List.of(3, 3, 3), "pass",
                        0.875, 0.65184, 0.99270, State.SUPPORTED, false, 5),
                Arguments.of("I: four good answers", Level.BEGINNER, 2, List.of(2, 2, 2, 2), "pass",
                        0.70370, 0.44103, 0.91259, State.WEAK, true, 5));
    }

    @ParameterizedTest(name = "{0}")
    @MethodSource("cases")
    void matchesTheScipyTable(String name, Level level, int code, List<Integer> viva, String modify,
                              double point, double low, double high, State state, boolean review, int ladder) {
        ScoringResult result = scorer.score(input(level, code, viva, modify, 0));

        assertThat(result.pointEstimate().doubleValue()).isCloseTo(point, within(1e-5));
        assertThat(result.ciLow().doubleValue()).isCloseTo(low, within(2e-5));
        assertThat(result.ciHigh().doubleValue()).isCloseTo(high, within(2e-5));
        assertThat(result.state()).isEqualTo(state);
        assertThat(result.needsReview()).isEqualTo(review);
        assertThat(result.ladderLevel()).isEqualTo(ladder);
    }

    @Test
    void r1GivesBothReasonsWhenBothApply() {
        ScoringResult result = scorer.score(input(Level.BEGINNER, 1, List.of(), "-", 0));

        assertThat(result.state()).isEqualTo(State.INSUFFICIENT);
        assertThat(result.reasons()).containsExactly(Reason.R1_NO_STUDENT_CODE, Reason.R1_FEW_OBSERVATIONS);
        assertThat(result.needsReview()).isFalse();
    }

    @Test
    void theModifyTaskCountsAsTwoObservations() {
        // D14: code + one answer + the task twice = 4 observations, so R1 does not fire
        ScoringResult result = scorer.score(input(Level.BEGINNER, 3, List.of(3), "pass", 0));

        assertThat(result.observations()).extracting(Observation::kind).containsExactly(
                Observation.Kind.CODE, Observation.Kind.VIVA_ANSWER,
                Observation.Kind.MODIFY_TASK, Observation.Kind.MODIFY_TASK);
        assertThat(result.state()).isNotEqualTo(State.INSUFFICIENT);
    }

    @Test
    void observationsPointAtTheirSources() {
        ScoringResult result = scorer.score(input(Level.BEGINNER, 3, List.of(2, 1), "fail", 0));

        assertThat(result.observations()).containsExactly(
                new Observation(Observation.Kind.CODE, new BigDecimal("1.00000"), 900L),
                new Observation(Observation.Kind.VIVA_ANSWER, new BigDecimal("0.66667"), 100L),
                new Observation(Observation.Kind.VIVA_ANSWER, new BigDecimal("0.33333"), 101L),
                new Observation(Observation.Kind.MODIFY_TASK, BigDecimal.ZERO, 50L),
                new Observation(Observation.Kind.MODIFY_TASK, BigDecimal.ZERO, 50L));
    }

    @Test
    void anUnmarkedFlaggedAnswerNeedsReviewButKeepsTheState() {
        ScoringResult result = scorer.score(input(Level.INTERMEDIATE, 3, List.of(3, 3, 3), "pass", 1));

        assertThat(result.state()).isEqualTo(State.SUPPORTED);
        assertThat(result.needsReview()).isTrue();
        assertThat(result.reasons()).containsExactly(Reason.R2_INTERVAL_ABOVE_THRESHOLD, Reason.F3_GRADE_NEEDS_FACULTY);
    }

    @Test
    void passingTheTaskAfterPoorAnswersIsAConflict() {
        ScoringResult result = scorer.score(input(Level.BEGINNER, 3, List.of(1, 1, 1), "pass", 0));

        assertThat(result.reasons()).contains(Reason.F2_SIGNALS_DISAGREE);
    }

    @Test
    void noModifyRunMeansNoConflict() {
        ScoringResult result = scorer.score(input(Level.BEGINNER, 3, List.of(3, 3, 3), "-", 0));

        assertThat(result.reasons()).doesNotContain(Reason.F2_SIGNALS_DISAGREE);
        assertThat(result.ladderLevel()).isEqualTo(4);
    }

    @Test
    void theThresholdFollowsTheClaimedLevel() {
        assertThat(scorer.score(input(Level.BEGINNER, 3, List.of(), "-", 0)).threshold()).isEqualByComparingTo("0.50");
        assertThat(scorer.score(input(Level.INTERMEDIATE, 3, List.of(), "-", 0)).threshold()).isEqualByComparingTo("0.60");
        assertThat(scorer.score(input(Level.ADVANCED, 3, List.of(), "-", 0)).threshold()).isEqualByComparingTo("0.70");
    }

    @Test
    void theSameInputsGiveTheSameHash() {
        ScoringResult first = scorer.score(input(Level.BEGINNER, 3, List.of(2, 3), "pass", 0));
        ScoringResult again = scorer.score(input(Level.BEGINNER, 3, List.of(2, 3), "pass", 0));
        ScoringResult changed = scorer.score(input(Level.BEGINNER, 3, List.of(2, 2), "pass", 0));
        EvidenceScorer newRules = new EvidenceScorer(new ScoringProperties("rules-v2", RULES.beginner(),
                RULES.intermediate(), RULES.advanced(), RULES.maxIntervalWidth(), RULES.credibleMass()));

        assertThat(again).isEqualTo(first);
        assertThat(first.inputsHash()).hasSize(64);
        assertThat(changed.inputsHash()).isNotEqualTo(first.inputsHash());
        assertThat(newRules.score(input(Level.BEGINNER, 3, List.of(2, 3), "pass", 0)).inputsHash())
                .isNotEqualTo(first.inputsHash());
    }

    static ScoringInput input(Level level, int code, List<Integer> viva, String modify, int flagged) {
        List<AnswerScore> answers = new ArrayList<>();
        for (int i = 0; i < viva.size(); i++) {
            answers.add(new AnswerScore(100 + i, viva.get(i)));
        }
        ModifyOutcome outcome = switch (modify) {
            case "pass" -> new ModifyOutcome(50, true);
            case "fail" -> new ModifyOutcome(50, false);
            default -> null;
        };
        return new ScoringInput(level, code, 900L, code, answers, flagged, outcome);
    }
}
