package edu.sit.skillproof.scoring;

import edu.sit.skillproof.claim.Claim;
import java.util.List;

/**
 * Everything a verdict depends on, and nothing else (FR-EC-1). Built from stored records only.
 *
 * @param maxCodeLevel     highest CODE evidence level, 0 if none (D14); this is the code observation
 * @param maxCodeItemId    the evidence item that gave {@code maxCodeLevel}, for the card's links (FR-EC-2)
 * @param maxAnyLevel      highest level of any evidence type, for the ladder (documents give at most 1)
 * @param answers          viva answers that have a score (LLM grade, or faculty score for a flagged answer)
 * @param unmarkedFlagged  answers whose grade failed its checks and that faculty have not scored yet (F3)
 * @param modify           the modify task result, or null if there was none, it was unavailable or not run (D35)
 */
public record ScoringInput(Claim.Level claimedLevel, int maxCodeLevel, Long maxCodeItemId, int maxAnyLevel,
                           List<AnswerScore> answers, int unmarkedFlagged, ModifyOutcome modify) {

    public ScoringInput {
        answers = List.copyOf(answers);
    }

    public record AnswerScore(long answerId, int score) {
    }

    public record ModifyOutcome(long taskId, boolean passed) {
    }
}
