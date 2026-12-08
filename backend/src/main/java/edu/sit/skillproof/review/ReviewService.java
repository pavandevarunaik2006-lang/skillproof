package edu.sit.skillproof.review;

import edu.sit.skillproof.audit.AuditService;
import edu.sit.skillproof.claim.Claim;
import edu.sit.skillproof.claim.ClaimRepository;
import edu.sit.skillproof.common.ApiExceptionHandler.ApiException;
import edu.sit.skillproof.scoring.ScoringResult;
import edu.sit.skillproof.scoring.Verdict;
import edu.sit.skillproof.scoring.VerdictRepository;
import edu.sit.skillproof.scoring.VerdictService;
import edu.sit.skillproof.skill.Skill;
import edu.sit.skillproof.skill.SkillRepository;
import edu.sit.skillproof.user.User;
import edu.sit.skillproof.user.UserRepository;
import edu.sit.skillproof.viva.ModifyTask;
import edu.sit.skillproof.viva.ModifyTaskRepository;
import edu.sit.skillproof.viva.VivaAnswer;
import edu.sit.skillproof.viva.VivaAnswerRepository;
import edu.sit.skillproof.viva.VivaQuestion;
import edu.sit.skillproof.viva.VivaQuestionRepository;
import edu.sit.skillproof.viva.VivaSession;
import edu.sit.skillproof.viva.VivaSessionRepository;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Faculty review (FR-FR-1, FR-FR-2, FR-FR-4): the queue of flagged cards and appeals, the detail a
 * reviewer needs, and confirm / override with a mandatory note. Students appear only by a short
 * pseudonymous reference, never by name, email or USN (D43).
 */
@Service
public class ReviewService {

    public static final int MIN_NOTE_LENGTH = 10;
    public static final int MAX_EXTENSION_S = 1800;

    private final VerdictRepository verdicts;
    private final VerdictService verdictService;
    private final ReviewRepository reviews;
    private final AppealRepository appeals;
    private final ClaimRepository claims;
    private final SkillRepository skills;
    private final VivaSessionRepository sessions;
    private final VivaQuestionRepository questions;
    private final VivaAnswerRepository answers;
    private final ModifyTaskRepository tasks;
    private final UserRepository users;
    private final EvidenceCardService cards;
    private final AuditService audit;
    private final TransactionTemplate transactions;
    private final Clock clock;

    public ReviewService(VerdictRepository verdicts, VerdictService verdictService, ReviewRepository reviews,
                         AppealRepository appeals, ClaimRepository claims, SkillRepository skills,
                         VivaSessionRepository sessions, VivaQuestionRepository questions, VivaAnswerRepository answers,
                         ModifyTaskRepository tasks, UserRepository users, EvidenceCardService cards,
                         AuditService audit, TransactionTemplate transactions, Clock clock) {
        this.verdicts = verdicts;
        this.verdictService = verdictService;
        this.reviews = reviews;
        this.appeals = appeals;
        this.claims = claims;
        this.skills = skills;
        this.sessions = sessions;
        this.questions = questions;
        this.answers = answers;
        this.tasks = tasks;
        this.users = users;
        this.cards = cards;
        this.audit = audit;
        this.transactions = transactions;
        this.clock = clock;
    }

    /** Why a verdict is in the queue. */
    public enum QueueReason { FLAGGED, APPEAL }

    public record QueueItem(long verdictId, long claimId, String studentRef, String skillName, Claim.Level claimedLevel,
                            ScoringResult.State state, BigDecimal ciLow, BigDecimal ciHigh, List<QueueReason> why,
                            String appealReason, Instant waitingSince) {
    }

    /** Everything about one answer, including the grader's quote and rationale (FR-FR-1). */
    public record AnswerDetail(long answerId, int position, String question, String filePath, int lineStart,
                               int lineEnd, String snippet, int snippetStart, String answer, boolean late,
                               VivaAnswer.GradeStatus gradeStatus, Integer llmScore, String llmQuote,
                               String llmRationale, String gradeNote, Integer facultyScore) {
    }

    /** The full modify-task record, test output included (D36: faculty see what students do not). */
    public record ModifyDetail(long taskId, ModifyTask.Status status, String filePath, String instruction,
                               String patch, String runStatus, String summary, String output, String logRef,
                               String unavailableReason) {
    }

    public record HistoryLine(long reviewId, Review.Action action, ScoringResult.State newState, String note,
                              Instant at) {
    }

    public record Detail(String studentRef, boolean latest, EvidenceCardService.CardView card,
                         EvidenceCardService.VerdictView verdict, Integer timeExtensionS, List<AnswerDetail> answers,
                         ModifyDetail modify, List<HistoryLine> history,
                         EvidenceCardService.AppealView openAppeal) {
    }

    /** FR-FR-1: flagged, unreviewed latest verdicts and open appeals, oldest first. */
    public List<QueueItem> queue() {
        return transactions.execute(status -> {
            Map<Long, Verdict> byId = new LinkedHashMap<>();
            Map<Long, Instant> since = new LinkedHashMap<>();
            Map<Long, List<QueueReason>> why = new LinkedHashMap<>();
            List<Verdict> flagged = verdicts.findLatestNeedingReview();
            Set<Long> reviewed = reviews.findByVerdictIdIn(flagged.stream().map(Verdict::getId).toList()).stream()
                    .map(Review::getVerdictId).collect(Collectors.toSet());
            for (Verdict v : flagged) {
                if (!reviewed.contains(v.getId())) {
                    byId.put(v.getId(), v);
                    since.put(v.getId(), v.getComputedAt());
                    why.computeIfAbsent(v.getId(), id -> new ArrayList<>()).add(QueueReason.FLAGGED);
                }
            }
            Map<Long, Appeal> appealByVerdict = new LinkedHashMap<>();
            for (Appeal a : appeals.findByStatusOrderByCreatedAtAscIdAsc(Appeal.Status.OPEN)) {
                Verdict v = byId.computeIfAbsent(a.getVerdictId(), id -> verdicts.findById(id).orElse(null));
                if (v == null) {
                    continue;
                }
                appealByVerdict.put(v.getId(), a);
                since.merge(v.getId(), a.getCreatedAt(), (x, y) -> x.isBefore(y) ? x : y);
                why.computeIfAbsent(v.getId(), id -> new ArrayList<>()).add(QueueReason.APPEAL);
            }
            List<QueueItem> items = new ArrayList<>();
            for (Verdict v : byId.values()) {
                Claim claim = claims.findById(v.getClaimId()).orElse(null);
                if (claim == null) {
                    continue;
                }
                Appeal appeal = appealByVerdict.get(v.getId());
                items.add(new QueueItem(v.getId(), claim.getId(), studentRef(claim.getUserId()), skillName(claim),
                        claim.getClaimedLevel(), v.getState(), v.getCiLow(), v.getCiHigh(), why.get(v.getId()),
                        appeal == null ? null : appeal.getReason(), since.get(v.getId())));
            }
            items.sort(Comparator.comparing(QueueItem::waitingSince).thenComparing(QueueItem::verdictId));
            return items;
        });
    }

    /** FR-FR-1: claim, evidence, answers, grader quotes and test logs for one verdict. */
    public Detail detail(long verdictId) {
        Verdict v = verdicts.findById(verdictId).orElseThrow(() -> EvidenceCardService.verdictNotFound(verdictId));
        Claim claim = claims.findById(v.getClaimId()).orElseThrow();
        EvidenceCardService.CardView card = cards.card(0, true, claim.getId());
        return transactions.execute(status -> {
            boolean latest = card.verdict() != null && card.verdict().id() == verdictId;
            Optional<Review> review = reviews.findFirstByVerdictIdOrderByCreatedAtDescIdDesc(verdictId);
            Integer extension = v.getSessionId() == null ? null
                    : sessions.findById(v.getSessionId()).map(VivaSession::getTimeExtensionS).orElse(null);
            List<HistoryLine> history = reviews.findByVerdictIdIn(List.of(verdictId)).stream()
                    .sorted(Comparator.comparing(Review::getId))
                    .map(r -> new HistoryLine(r.getId(), r.getAction(), r.getNewState(), r.getNote(), r.getCreatedAt()))
                    .toList();
            EvidenceCardService.AppealView open = appeals.findByVerdictIdInAndStatus(List.of(verdictId),
                    Appeal.Status.OPEN).stream().findFirst().map(EvidenceCardService::appealView).orElse(null);
            return new Detail(studentRef(claim.getUserId()), latest, card, cards.verdictView(v, review), extension,
                    answerDetails(v.getSessionId()), modifyDetail(v.getSessionId()), history, open);
        });
    }

    /**
     * FR-FR-2: confirm or override with a mandatory note. The system verdict is never changed; the
     * decision is stored beside it and any open appeal is resolved. FR-FR-4: audited under the reviewer's
     * pseudonymous ID (the note itself stays in the reviews table).
     */
    public HistoryLine decide(long reviewerId, long verdictId, Review.Action action, ScoringResult.State newState,
                              String note) {
        return transactions.execute(status -> {
            Verdict v = verdicts.findById(verdictId).orElseThrow(() -> EvidenceCardService.verdictNotFound(verdictId));
            Verdict latest = verdicts.findFirstByClaimIdOrderByComputedAtDescIdDesc(v.getClaimId()).orElseThrow();
            if (latest.getId() != verdictId) {
                throw new ApiException(HttpStatus.CONFLICT, "verdict-superseded", "Verdict superseded",
                        "The inputs changed and a newer verdict exists. Review that one instead.");
            }
            String text = note == null ? "" : note.strip();
            if (text.length() < MIN_NOTE_LENGTH) {
                throw new ApiException(HttpStatus.BAD_REQUEST, "review-note", "Note required",
                        "Write a note of at least " + MIN_NOTE_LENGTH + " characters explaining the decision.");
            }
            ScoringResult.State decided = action == Review.Action.CONFIRM ? v.getState() : newState;
            if (decided == null) {
                throw new ApiException(HttpStatus.BAD_REQUEST, "review-state", "New state required",
                        "Choose the state that replaces the system verdict.");
            }
            ScoringResult.State before = reviews.findFirstByVerdictIdOrderByCreatedAtDescIdDesc(verdictId)
                    .map(Review::getNewState).orElse(v.getState());
            Review saved = reviews.save(new Review(verdictId, reviewerId, action, decided, text));
            for (Appeal appeal : appeals.findByVerdictIdInAndStatus(List.of(verdictId), Appeal.Status.OPEN)) {
                appeal.resolve(saved.getId(), Instant.now(clock));
                appeals.save(appeal);
            }
            audit.record(pseudoId(reviewerId), "verdict", verdictId, "REVIEW_" + action.name(),
                    Map.of("state", before.name()), Map.of("state", decided.name(), "reviewId", saved.getId()));
            verdictService.refreshStatus(claims.findById(v.getClaimId()).orElseThrow(), v);
            return new HistoryLine(saved.getId(), action, decided, text, saved.getCreatedAt());
        });
    }

    /** F3: faculty score a flagged answer; the verdict is then recomputed with that score. */
    public Detail scoreAnswer(long reviewerId, long answerId, int score) {
        long claimId = transactions.execute(status -> {
            VivaAnswer answer = answers.findById(answerId).orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND,
                    "answer-not-found", "Answer not found", "No answer " + answerId + "."));
            if (answer.getGradeStatus() != VivaAnswer.GradeStatus.FLAGGED) {
                throw new ApiException(HttpStatus.CONFLICT, "answer-not-flagged", "Answer already graded",
                        "Only answers whose grade was flagged are scored here; use double-marking for others.");
            }
            Integer before = answer.getFacultyScore();
            answer.scoredByFaculty(score);
            answers.save(answer);
            audit.record(pseudoId(reviewerId), "viva_answer", answerId, "FACULTY_SCORE",
                    before == null ? null : Map.of("score", before), Map.of("score", score));
            VivaQuestion q = questions.findById(answer.getQuestionId()).orElseThrow();
            return sessions.findById(q.getSessionId()).orElseThrow().getClaimId();
        });
        verdictService.recompute(claimId);
        Verdict latest = verdicts.findFirstByClaimIdOrderByComputedAtDescIdDesc(claimId).orElseThrow();
        return detail(latest.getId());
    }

    /** NFR-11 / D13: more time for every question of a viva, for a student who needs it. */
    public int extendTimer(long reviewerId, long sessionId, int extraSeconds) {
        if (extraSeconds <= 0 || extraSeconds > MAX_EXTENSION_S) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "extension-range", "Extension out of range",
                    "Give between 1 and " + MAX_EXTENSION_S + " extra seconds.");
        }
        return transactions.execute(status -> {
            VivaSession session = sessions.findById(sessionId).orElseThrow(() -> new ApiException(
                    HttpStatus.NOT_FOUND, "viva-not-found", "Viva not found", "No viva " + sessionId + "."));
            if (session.getStatus() == VivaSession.Status.FINISHED || session.getStatus() == VivaSession.Status.FAILED) {
                throw new ApiException(HttpStatus.CONFLICT, "viva-closed", "Viva closed",
                        "This viva has ended; extra time no longer applies.");
            }
            int before = session.getTimeExtensionS();
            if (before + extraSeconds > MAX_EXTENSION_S) {
                throw new ApiException(HttpStatus.BAD_REQUEST, "extension-range", "Extension out of range",
                        "A viva can get at most " + MAX_EXTENSION_S + " extra seconds in total.");
            }
            session.extendTime(extraSeconds);
            sessions.save(session);
            audit.record(pseudoId(reviewerId), "viva_session", sessionId, "EXTEND_TIME",
                    Map.of("timeExtensionS", before), Map.of("timeExtensionS", session.getTimeExtensionS()));
            return session.getTimeExtensionS();
        });
    }

    private List<AnswerDetail> answerDetails(Long sessionId) {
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
            return new AnswerDetail(a.getId(), q.getPosition(), q.getPromptText(), q.getFilePath(), q.getLineStart(),
                    q.getLineEnd(), q.getSnippetText(), q.getSnippetStart(), a.getAnswerText(), a.isLate(),
                    a.getGradeStatus(), a.getLlmScore(), a.getLlmQuote(), a.getLlmRationale(), a.getGradeNote(),
                    a.getFacultyScore());
        }).toList();
    }

    private ModifyDetail modifyDetail(Long sessionId) {
        if (sessionId == null) {
            return null;
        }
        return tasks.findBySessionId(sessionId).map(t -> new ModifyDetail(t.getId(), t.getStatus(), t.getFilePath(),
                t.getInstruction(), t.getPatchText(), t.getRunStatus(), t.getRunSummary(), t.getRunOutput(),
                t.getRunLogRef(), t.getUnavailableReason())).orElse(null);
    }

    private String skillName(Claim claim) {
        return skills.findById(claim.getSkillId()).map(Skill::getName).orElse("");
    }

    /** "Student 3f2a9c1d": the first 8 characters of the pseudonymous ID (D43). */
    String studentRef(long userId) {
        return users.findById(userId).map(u -> "Student " + u.getPseudoId().substring(0, 8)).orElse("Student (deleted)");
    }

    private String pseudoId(long userId) {
        return users.findById(userId).map(User::getPseudoId).orElse(null);
    }
}
