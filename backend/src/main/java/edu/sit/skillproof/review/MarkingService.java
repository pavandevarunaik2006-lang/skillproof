package edu.sit.skillproof.review;

import edu.sit.skillproof.audit.AuditService;
import edu.sit.skillproof.common.ApiExceptionHandler.ApiException;
import edu.sit.skillproof.claim.ClaimRepository;
import edu.sit.skillproof.skill.Skill;
import edu.sit.skillproof.skill.SkillRepository;
import edu.sit.skillproof.user.User;
import edu.sit.skillproof.user.UserRepository;
import edu.sit.skillproof.viva.VivaAnswer;
import edu.sit.skillproof.viva.VivaAnswerRepository;
import edu.sit.skillproof.viva.VivaQuestion;
import edu.sit.skillproof.viva.VivaQuestionRepository;
import edu.sit.skillproof.viva.VivaSession;
import edu.sit.skillproof.viva.VivaSessionRepository;
import java.util.Map;
import java.util.Optional;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Blind double-marking (FR-FR-3, D11, D44): faculty mark assessed answers against the rubric without
 * seeing the LLM grade, another reviewer's mark or who the student is. Marks are for the evaluation
 * (M5) and never change a verdict.
 */
@Service
public class MarkingService {

    /** Two faculty marks per answer are enough for inter-rater agreement. */
    public static final int MARKS_PER_ANSWER = 2;

    private final AnswerMarkRepository marks;
    private final VivaAnswerRepository answers;
    private final VivaQuestionRepository questions;
    private final VivaSessionRepository sessions;
    private final ClaimRepository claims;
    private final SkillRepository skills;
    private final UserRepository users;
    private final AuditService audit;
    private final TransactionTemplate transactions;

    public MarkingService(AnswerMarkRepository marks, VivaAnswerRepository answers, VivaQuestionRepository questions,
                          VivaSessionRepository sessions, ClaimRepository claims, SkillRepository skills,
                          UserRepository users, AuditService audit, TransactionTemplate transactions) {
        this.marks = marks;
        this.answers = answers;
        this.questions = questions;
        this.sessions = sessions;
        this.claims = claims;
        this.skills = skills;
        this.users = users;
        this.audit = audit;
        this.transactions = transactions;
    }

    /** What a marker sees: the question, its code and the answer. No grade, no student. */
    public record MarkItem(long answerId, String skillName, String question, String filePath, int lineStart,
                           int lineEnd, String snippet, int snippetStart, String answer, String rubricJson) {
    }

    public record Stats(long markedByYou, long answersMarkedOnce, long answersMarkedTwice, int marksPerAnswer) {
    }

    /** The oldest assessed answer this reviewer has not marked and that still needs a mark. */
    public Optional<MarkItem> next(long reviewerId) {
        return transactions.execute(status -> marks.findMarkable(reviewerId, MARKS_PER_ANSWER, PageRequest.of(0, 1))
                .stream().findFirst().map(this::item));
    }

    public Stats stats(long reviewerId) {
        return transactions.execute(status -> new Stats(marks.countByReviewerId(reviewerId),
                marks.countAnswersWithMarks(1), marks.countAnswersWithMarks(MARKS_PER_ANSWER), MARKS_PER_ANSWER));
    }

    public Stats mark(long reviewerId, long answerId, int score, String note) {
        if (score < 0 || score > 3) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "mark-score", "Score out of range",
                    "Use the rubric: a whole number from 0 to 3.");
        }
        transactions.executeWithoutResult(status -> {
            if (marks.existsByAnswerIdAndReviewerId(answerId, reviewerId)) {
                throw new ApiException(HttpStatus.CONFLICT, "already-marked", "Already marked",
                        "You have already marked this answer.");
            }
            if (!markable(answerId)) {
                throw new ApiException(HttpStatus.CONFLICT, "not-markable", "Answer not open for marking",
                        "This answer is not in the double-marking pool, or it already has enough marks.");
            }
            String text = note == null || note.isBlank() ? null : note.strip();
            AnswerMark saved = marks.save(new AnswerMark(answerId, reviewerId, score, text));
            String actor = users.findById(reviewerId).map(User::getPseudoId).orElse(null);
            audit.record(actor, "answer_mark", saved.getId(), "MARK", null, Map.of("answerId", answerId));
        });
        return stats(reviewerId);
    }

    private MarkItem item(VivaAnswer answer) {
        VivaQuestion q = questions.findById(answer.getQuestionId()).orElseThrow();
        String skill = sessions.findById(q.getSessionId())
                .flatMap(s -> claims.findById(s.getClaimId()))
                .flatMap(c -> skills.findById(c.getSkillId()))
                .map(Skill::getName).orElse("");
        return new MarkItem(answer.getId(), skill, q.getPromptText(), q.getFilePath(), q.getLineStart(),
                q.getLineEnd(), q.getSnippetText(), q.getSnippetStart(), answer.getAnswerText(), q.getRubricJson());
    }

    /** The same pool rules as {@link AnswerMarkRepository#findMarkable}, for one answer. */
    private boolean markable(long answerId) {
        Optional<VivaAnswer> answer = answers.findById(answerId);
        if (answer.isEmpty() || answer.get().getGradeStatus() == VivaAnswer.GradeStatus.PENDING
                || marks.countByAnswerId(answerId) >= MARKS_PER_ANSWER) {
            return false;
        }
        return questions.findById(answer.get().getQuestionId())
                .flatMap(q -> sessions.findById(q.getSessionId()))
                .filter(s -> s.getMode() == VivaSession.Mode.ASSESSED && s.getStatus() == VivaSession.Status.FINISHED)
                .isPresent();
    }
}
