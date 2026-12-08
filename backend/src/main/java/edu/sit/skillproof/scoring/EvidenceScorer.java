package edu.sit.skillproof.scoring;

import edu.sit.skillproof.scoring.ScoringResult.Observation;
import edu.sit.skillproof.scoring.ScoringResult.Reason;
import edu.sit.skillproof.scoring.ScoringResult.State;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.ArrayList;
import java.util.HexFormat;
import java.util.List;
import org.apache.commons.math3.distribution.BetaDistribution;

/**
 * The EvidenceCard verdict (PRD "Verdict computation", FR-EC-1). Pure and deterministic: no clock,
 * no database, no LLM. The same input always gives the same result and the same {@code inputsHash} (NFR-7).
 */
public final class EvidenceScorer {

    private static final int SCALE = 5;          // verdicts store DECIMAL(6,5)
    private static final int MIN_CODE_LEVEL = 2;  // R1
    private static final int MIN_OBSERVATIONS = 3;
    private static final int EXPLAINED_MEAN = 2;  // ladder level 4 and F2

    private final ScoringProperties rules;

    public EvidenceScorer(ScoringProperties rules) {
        this.rules = rules;
    }

    public ScoringResult score(ScoringInput input) {
        List<Observation> observations = observations(input);
        double successes = successes(input);
        double failures = observations.size() - successes;

        BetaDistribution beta = new BetaDistribution(null, 1 + successes, 1 + failures);
        double tail = (1 - rules.credibleMass()) / 2;
        BigDecimal low = round(beta.inverseCumulativeProbability(tail));
        BigDecimal high = round(beta.inverseCumulativeProbability(1 - tail));
        BigDecimal point = round((1 + successes) / (2 + successes + failures));
        BigDecimal threshold = threshold(input);

        List<Reason> reasons = new ArrayList<>();
        State state = state(input, observations.size(), low, threshold, reasons);
        boolean needsReview = flags(input, state, low, high, reasons);

        return new ScoringResult(state, point, low, high, threshold, needsReview, List.copyOf(reasons),
                observations, ladderLevel(input), inputsHash(input));
    }

    /** Code once (level / 3), each answer once (score / 3), the modify task twice (D14, D35). */
    static List<Observation> observations(ScoringInput input) {
        List<Observation> list = new ArrayList<>();
        list.add(new Observation(Observation.Kind.CODE, third(input.maxCodeLevel()), input.maxCodeItemId()));
        for (ScoringInput.AnswerScore answer : input.answers()) {
            list.add(new Observation(Observation.Kind.VIVA_ANSWER, third(answer.score()), answer.answerId()));
        }
        if (input.modify() != null) {
            BigDecimal x = input.modify().passed() ? BigDecimal.ONE : BigDecimal.ZERO;
            Observation run = new Observation(Observation.Kind.MODIFY_TASK, x, input.modify().taskId());
            list.add(run);
            list.add(run);
        }
        return List.copyOf(list);
    }

    /** S from the raw integers, so 2/3 is exact and not the rounded value shown on the card. */
    private static double successes(ScoringInput input) {
        int thirds = input.maxCodeLevel();
        for (ScoringInput.AnswerScore answer : input.answers()) {
            thirds += answer.score();
        }
        double modify = input.modify() != null && input.modify().passed() ? 2 : 0;
        return thirds / 3.0 + modify;
    }

    private State state(ScoringInput input, int count, BigDecimal low, BigDecimal threshold, List<Reason> reasons) {
        boolean insufficient = false;
        if (input.maxCodeLevel() < MIN_CODE_LEVEL) {
            reasons.add(Reason.R1_NO_STUDENT_CODE);
            insufficient = true;
        }
        if (count < MIN_OBSERVATIONS) {
            reasons.add(Reason.R1_FEW_OBSERVATIONS);
            insufficient = true;
        }
        if (insufficient) {
            return State.INSUFFICIENT;
        }
        if (low.compareTo(threshold) >= 0) {
            reasons.add(Reason.R2_INTERVAL_ABOVE_THRESHOLD);
            return State.SUPPORTED;
        }
        reasons.add(Reason.R3_INTERVAL_BELOW_THRESHOLD);
        return State.WEAK;
    }

    /**
     * F1 applies only once there is enough evidence for a verdict: an INSUFFICIENT card is always wide,
     * and flagging every one of them would bury the faculty queue (D39).
     */
    private boolean flags(ScoringInput input, State state, BigDecimal low, BigDecimal high, List<Reason> reasons) {
        if (state != State.INSUFFICIENT && high.subtract(low).compareTo(rules.maxIntervalWidth()) > 0) {
            reasons.add(Reason.F1_WIDE_INTERVAL);
        }
        if (signalsDisagree(input)) {
            reasons.add(Reason.F2_SIGNALS_DISAGREE);
        }
        if (input.unmarkedFlagged() > 0) {
            reasons.add(Reason.F3_GRADE_NEEDS_FACULTY);
        }
        return reasons.stream().anyMatch(r -> r.name().startsWith("F"));
    }

    /** F2: explained well but failed the modify task, or explained poorly but passed it. */
    static boolean signalsDisagree(ScoringInput input) {
        if (input.modify() == null || input.answers().isEmpty()) {
            return false;
        }
        boolean explained = vivaMeanAtLeast(input, EXPLAINED_MEAN);
        return explained != input.modify().passed();
    }

    /** The highest rung reached on the PRD evidence ladder (0-5). */
    static int ladderLevel(ScoringInput input) {
        if (input.modify() != null && input.modify().passed()) {
            return 5;
        }
        if (!input.answers().isEmpty() && vivaMeanAtLeast(input, EXPLAINED_MEAN)) {
            return 4;
        }
        return Math.max(0, Math.min(3, input.maxAnyLevel()));
    }

    private static boolean vivaMeanAtLeast(ScoringInput input, int mean) {
        int sum = input.answers().stream().mapToInt(ScoringInput.AnswerScore::score).sum();
        return sum >= mean * input.answers().size();
    }

    private BigDecimal threshold(ScoringInput input) {
        return switch (input.claimedLevel()) {
            case BEGINNER -> rules.beginner();
            case INTERMEDIATE -> rules.intermediate();
            case ADVANCED -> rules.advanced();
        };
    }

    /** SHA-256 of a canonical text form of the inputs and the rules version (NFR-7). */
    String inputsHash(ScoringInput input) {
        StringBuilder text = new StringBuilder()
                .append("rules=").append(rules.rulesVersion())
                .append(";level=").append(input.claimedLevel())
                .append(";code=").append(input.maxCodeLevel()).append('@').append(input.maxCodeItemId())
                .append(";any=").append(input.maxAnyLevel())
                .append(";flagged=").append(input.unmarkedFlagged())
                .append(";answers=");
        input.answers().stream()
                .sorted((a, b) -> Long.compare(a.answerId(), b.answerId()))
                .forEach(a -> text.append(a.answerId()).append(':').append(a.score()).append(','));
        text.append(";modify=");
        if (input.modify() != null) {
            text.append(input.modify().taskId()).append(':').append(input.modify().passed());
        }
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256").digest(text.toString().getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest);
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("SHA-256 is always available", e);
        }
    }

    private static BigDecimal third(int score) {
        return BigDecimal.valueOf(score).divide(BigDecimal.valueOf(3), SCALE, RoundingMode.HALF_UP);
    }

    private static BigDecimal round(double value) {
        return BigDecimal.valueOf(value).setScale(SCALE, RoundingMode.HALF_UP);
    }
}
