package edu.sit.skillproof.scoring;

import java.math.BigDecimal;
import java.util.List;

/**
 * The computed verdict. {@code reasons} are stable codes the UI words neutrally; {@code observations}
 * list every number that went in, each pointing at its source record (FR-EC-2).
 */
public record ScoringResult(State state, BigDecimal pointEstimate, BigDecimal ciLow, BigDecimal ciHigh,
                            BigDecimal threshold, boolean needsReview, List<Reason> reasons,
                            List<Observation> observations, int ladderLevel, String inputsHash) {

    public enum State { SUPPORTED, WEAK, INSUFFICIENT }

    /** R1-R3 say why the state was chosen; F1-F3 say why the card needs review. */
    public enum Reason {
        R1_NO_STUDENT_CODE, R1_FEW_OBSERVATIONS, R2_INTERVAL_ABOVE_THRESHOLD, R3_INTERVAL_BELOW_THRESHOLD,
        F1_WIDE_INTERVAL, F2_SIGNALS_DISAGREE, F3_GRADE_NEEDS_FACULTY
    }

    /** One observation: its kind, its score between 0 and 1, and the record it came from. */
    public record Observation(Kind kind, BigDecimal score, Long sourceId) {

        public enum Kind { CODE, VIVA_ANSWER, MODIFY_TASK }
    }
}
