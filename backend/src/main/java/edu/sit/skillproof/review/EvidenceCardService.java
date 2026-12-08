package edu.sit.skillproof.review;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import edu.sit.skillproof.audit.AuditService;
import edu.sit.skillproof.claim.Claim;
import edu.sit.skillproof.claim.ClaimRepository;
import edu.sit.skillproof.common.ApiExceptionHandler.ApiException;
import edu.sit.skillproof.scoring.ScoringResult;
import edu.sit.skillproof.scoring.Verdict;
import edu.sit.skillproof.scoring.VerdictRepository;
import edu.sit.skillproof.scoring.VerdictService;
import edu.sit.skillproof.skill.SkillRepository;
import edu.sit.skillproof.user.User;
import edu.sit.skillproof.user.UserRepository;
import edu.sit.skillproof.viva.ModifyTask;
import edu.sit.skillproof.viva.ModifyTaskRepository;
import edu.sit.skillproof.viva.VivaAnswer;
import edu.sit.skillproof.viva.VivaAnswerRepository;
import edu.sit.skillproof.viva.VivaQuestion;
import edu.sit.skillproof.viva.VivaQuestionRepository;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * The EvidenceCard (FR-EC-2) and the student's request for review (FR-EC-4). The card shows only
 * stored facts: the verdict, every observation with its source, the counted viva and the review.
 */
@Service
public class EvidenceCardService {

    private final ClaimRepository claims;
    private final SkillRepository skills;
    private final VerdictRepository verdicts;
    private final VerdictService verdictService;
    private final ReviewRepository reviews;
    private final AppealRepository appeals;
    private final VivaQuestionRepository questions;
    private final VivaAnswerRepository answers;
    private final ModifyTaskRepository tasks;
    private final UserRepository users;
    private final AuditService audit;
    private final ObjectMapper json;
    private final TransactionTemplate transactions;

    public EvidenceCardService(ClaimRepository claims, SkillRepository skills, VerdictRepository verdicts,
                               VerdictService verdictService, ReviewRepository reviews, AppealRepository appeals,
                               VivaQuestionRepository questions, VivaAnswerRepository answers,
                               ModifyTaskRepository tasks, UserRepository users, AuditService audit, ObjectMapper json,
                               TransactionTemplate transactions) {
        this.claims = claims;
        this.skills = skills;
        this.verdicts = verdicts;
        this.verdictService = verdictService;
        this.reviews = reviews;
        this.appeals = appeals;
        this.questions = questions;
        this.answers = answers;
        this.tasks = tasks;
        this.users = users;
        this.audit = audit;
        this.json = json;
        this.transactions = transactions;
    }

    public static final int MIN_APPEAL_LENGTH = 20;

    /** {@code state} is the faculty decision when there is one, else the system state; both are shown. */
    public record VerdictView(long id, ScoringResult.State systemState, ScoringResult.State state,
                              BigDecimal pointEstimate, BigDecimal ciLow, BigDecimal ciHigh, BigDecimal threshold,
                              int ladderLevel, boolean needsReview, List<String> reasons, String rulesVersion,
                              String inputsHash, Instant computedAt) {
    }

    public record ObservationView(String kind, BigDecimal score, Long sourceId) {
    }

    /** One counted viva answer. {@code scoredBy}: LLM, FACULTY, or AWAITING_FACULTY when its grade was flagged. */
    public record AnswerLine(long answerId, int position, String question, String filePath, int lineStart,
                             int lineEnd, Integer score, String scoredBy, boolean late) {
    }

    /** Assessed tasks show only the summary (D36). */
    public record ModifyLine(long taskId, ModifyTask.Status status, String runStatus, String summary) {
    }

    public record ReviewView(Review.Action action, ScoringResult.State newState, String note, Instant at) {
    }

    public record AppealView(long id, Appeal.Status status, String reason, Instant createdAt, Instant resolvedAt) {
    }

    public record CardView(long claimId, String skillName, Claim.Level claimedLevel, Claim.Status status,
                           VerdictView verdict, List<ObservationView> observations, Long sessionId,
                           List<AnswerLine> answers, ModifyLine modify, ReviewView review, AppealView appeal,
                           boolean canAppeal) {
    }

    /** Students see their own cards; faculty and admins can see any. */
    public CardView card(long viewerId, boolean isStaff, long claimId) {
        return transactions.execute(status -> {
            Claim claim = (isStaff ? claims.findById(claimId) : claims.findByIdAndUserId(claimId, viewerId))
                    .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "claim-not-found", "Claim not found",
                            "No claim " + claimId + "."));
            String skill = skills.findById(claim.getSkillId()).map(s -> s.getName()).orElse("");
            Optional<Verdict> latest = verdicts.findFirstByClaimIdOrderByComputedAtDescIdDesc(claimId);
            if (latest.isEmpty()) {
                return new CardView(claimId, skill, claim.getClaimedLevel(), claim.getStatus(), null, List.of(),
                        null, List.of(), null, null, null, false);
            }
            Verdict v = latest.get();
            Optional<Review> review = reviews.findFirstByVerdictIdOrderByCreatedAtDescIdDesc(v.getId());
            Optional<Appeal> appeal = appeals.findFirstByVerdictIdInOrderByCreatedAtDescIdDesc(List.of(v.getId()));
            boolean canAppeal = !isStaff && appeal.isEmpty();
            return new CardView(claimId, skill, claim.getClaimedLevel(), claim.getStatus(), verdictView(v, review),
                    observations(v), v.getSessionId(), answerLines(v.getSessionId()),
                    v.getSessionId() == null ? null : tasks.findBySessionId(v.getSessionId()).map(t ->
                            new ModifyLine(t.getId(), t.getStatus(), t.getRunStatus(), t.getRunSummary())).orElse(null),
                    review.map(r -> new ReviewView(r.getAction(), r.getNewState(), r.getNote(), r.getCreatedAt()))
                            .orElse(null),
                    appeal.map(EvidenceCardService::appealView).orElse(null), canAppeal);
        });
    }

    /**
     * FR-EC-4: a request for review of the latest verdict, with a reason. One per verdict; a newer
     * verdict can be appealed again. The card then shows "Under review".
     */
    public AppealView appeal(long userId, long verdictId, String reason) {
        return transactions.execute(status -> {
            Verdict v = verdicts.findById(verdictId).orElseThrow(() -> verdictNotFound(verdictId));
            Claim claim = claims.findByIdAndUserId(v.getClaimId(), userId).orElseThrow(() -> verdictNotFound(verdictId));
            Verdict latest = verdicts.findFirstByClaimIdOrderByComputedAtDescIdDesc(claim.getId()).orElseThrow();
            if (latest.getId() != verdictId) {
                throw new ApiException(HttpStatus.CONFLICT, "verdict-superseded", "Verdict superseded",
                        "A newer verdict exists for this claim. Reload the card.");
            }
            if (appeals.findFirstByVerdictIdInOrderByCreatedAtDescIdDesc(List.of(verdictId)).isPresent()) {
                throw new ApiException(HttpStatus.CONFLICT, "appeal-exists", "Review already requested",
                        "You have already requested a review of this verdict.");
            }
            String text = reason == null ? "" : reason.strip();
            if (text.length() < MIN_APPEAL_LENGTH) {
                throw new ApiException(HttpStatus.BAD_REQUEST, "appeal-reason", "Reason too short",
                        "Say in at least " + MIN_APPEAL_LENGTH + " characters what you think was missed.");
            }
            Appeal saved = appeals.save(new Appeal(verdictId, userId, text));
            String actor = users.findById(userId).map(User::getPseudoId).orElse(null);
            audit.record(actor, "appeal", saved.getId(), "OPEN", null, Map.of("verdictId", verdictId));
            verdictService.refreshStatus(claim, latest);
            return appealView(saved);
        });
    }

    VerdictView verdictView(Verdict v, Optional<Review> review) {
        return new VerdictView(v.getId(), v.getState(), review.map(Review::getNewState).orElse(v.getState()),
                v.getPointEstimate(), v.getCiLow(), v.getCiHigh(), v.getThreshold(), v.getLadderLevel(),
                v.isNeedsReview(), read(v.getReasons(), new TypeReference<List<String>>() { }), v.getRulesVersion(),
                v.getInputsHash(), v.getComputedAt());
    }

    List<ObservationView> observations(Verdict v) {
        return read(v.getObservations(), new TypeReference<List<ObservationView>>() { });
    }

    List<AnswerLine> answerLines(Long sessionId) {
        if (sessionId == null) {
            return List.of();
        }
        List<VivaQuestion> list = questions.findBySessionIdOrderByPositionAsc(sessionId);
        if (list.isEmpty()) {
            return List.of();
        }
        Map<Long, VivaAnswer> byQuestion = answers.findByQuestionIdIn(list.stream().map(VivaQuestion::getId).toList())
                .stream().collect(Collectors.toMap(VivaAnswer::getQuestionId, Function.identity()));
        return list.stream().filter(q -> byQuestion.containsKey(q.getId())).map(q -> {
            VivaAnswer a = byQuestion.get(q.getId());
            Integer score = VerdictService.scoreOf(a);
            String by = a.getFacultyScore() != null ? "FACULTY" : score != null ? "LLM" : "AWAITING_FACULTY";
            return new AnswerLine(a.getId(), q.getPosition(), q.getPromptText(), q.getFilePath(), q.getLineStart(),
                    q.getLineEnd(), score, by, a.isLate());
        }).toList();
    }

    static AppealView appealView(Appeal a) {
        return new AppealView(a.getId(), a.getStatus(), a.getReason(), a.getCreatedAt(), a.getResolvedAt());
    }

    private <T> List<T> read(String text, TypeReference<List<T>> type) {
        if (text == null || text.isBlank()) {
            return List.of();
        }
        try {
            return json.readValue(text, type);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("Stored verdict JSON is not readable", e);
        }
    }

    static ApiException verdictNotFound(long verdictId) {
        return new ApiException(HttpStatus.NOT_FOUND, "verdict-not-found", "Verdict not found",
                "No verdict " + verdictId + " for this account.");
    }
}
