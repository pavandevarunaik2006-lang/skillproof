package edu.sit.skillproof.review;

import static edu.sit.skillproof.TestEntities.entity;
import static edu.sit.skillproof.TestEntities.assertProblem;
import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyBoolean;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import edu.sit.skillproof.audit.AuditService;
import edu.sit.skillproof.claim.Claim;
import edu.sit.skillproof.claim.ClaimRepository;
import edu.sit.skillproof.scoring.ScoringResult;
import edu.sit.skillproof.scoring.Verdict;
import edu.sit.skillproof.scoring.VerdictRepository;
import edu.sit.skillproof.scoring.VerdictService;
import edu.sit.skillproof.skill.Skill;
import edu.sit.skillproof.skill.SkillRepository;
import edu.sit.skillproof.user.User;
import edu.sit.skillproof.user.UserRepository;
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
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

/** FR-FR-1 (queue), FR-FR-2 (confirm / override with a note), FR-FR-4 (audit), F3 scores, NFR-11 timers. */
class ReviewServiceTest {

    static final Instant T0 = Instant.parse("2026-12-08T09:00:00Z");

    VerdictRepository verdicts = mock(VerdictRepository.class);
    VerdictService verdictService = mock(VerdictService.class);
    ReviewRepository reviews = mock(ReviewRepository.class);
    AppealRepository appeals = mock(AppealRepository.class);
    ClaimRepository claims = mock(ClaimRepository.class);
    SkillRepository skills = mock(SkillRepository.class);
    VivaSessionRepository sessions = mock(VivaSessionRepository.class);
    VivaQuestionRepository questions = mock(VivaQuestionRepository.class);
    VivaAnswerRepository answers = mock(VivaAnswerRepository.class);
    ModifyTaskRepository tasks = mock(ModifyTaskRepository.class);
    UserRepository users = mock(UserRepository.class);
    EvidenceCardService cards = mock(EvidenceCardService.class);
    AuditService audit = mock(AuditService.class);

    ReviewService service = new ReviewService(verdicts, verdictService, reviews, appeals, claims, skills, sessions,
            questions, answers, tasks, users, cards, audit,
            new TransactionTemplate(mock(PlatformTransactionManager.class)), Clock.fixed(T0, ZoneOffset.UTC));

    Claim claim = entity(Claim.class, 7, "userId", 1L, "skillId", 2L, "claimedLevel", Claim.Level.BEGINNER);
    Verdict flagged = verdict(500, 7, T0.plusSeconds(60));

    @BeforeEach
    void setUp() {
        when(claims.findById(7L)).thenReturn(Optional.of(claim));
        when(skills.findById(2L)).thenReturn(Optional.of(entity(Skill.class, 2, "name", "SQL")));
        when(users.findById(1L)).thenReturn(Optional.of(entity(User.class, 1, "pseudoId",
                "3f2a9c1d-0000-4000-8000-000000000001", "name", "Asha Rao")));
        when(users.findById(9L)).thenReturn(Optional.of(entity(User.class, 9, "pseudoId",
                "99999999-0000-4000-8000-000000000009")));
        when(verdicts.findById(500L)).thenReturn(Optional.of(flagged));
        when(verdicts.findFirstByClaimIdOrderByComputedAtDescIdDesc(7L)).thenReturn(Optional.of(flagged));
        when(reviews.save(any())).thenAnswer(i -> {
            Review r = i.getArgument(0);
            ReflectionTestUtils.setField(r, "id", 600L);
            return r;
        });
    }

    @Test
    void theQueueMergesFlagsAndAppealsOldestFirstWithoutNames() {
        Claim other = entity(Claim.class, 8, "userId", 1L, "skillId", 2L, "claimedLevel", Claim.Level.ADVANCED);
        Verdict appealed = verdict(501, 8, T0.plusSeconds(10));
        Verdict reviewed = verdict(502, 7, T0);
        when(claims.findById(8L)).thenReturn(Optional.of(other));
        when(verdicts.findLatestNeedingReview()).thenReturn(List.of(flagged, reviewed));
        when(reviews.findByVerdictIdIn(List.of(500L, 502L))).thenReturn(List.of(
                new Review(502, 9, Review.Action.CONFIRM, ScoringResult.State.WEAK, "checked already")));
        Appeal appeal = new Appeal(501, 1, "The run timed out on a slow machine.");
        ReflectionTestUtils.setField(appeal, "createdAt", T0.plusSeconds(30));
        when(appeals.findByStatusOrderByCreatedAtAscIdAsc(Appeal.Status.OPEN)).thenReturn(List.of(appeal));
        when(verdicts.findById(501L)).thenReturn(Optional.of(appealed));

        List<ReviewService.QueueItem> queue = service.queue();

        assertThat(queue).extracting(ReviewService.QueueItem::verdictId).containsExactly(501L, 500L);
        assertThat(queue.get(0).why()).containsExactly(ReviewService.QueueReason.APPEAL);
        assertThat(queue.get(0).appealReason()).isEqualTo("The run timed out on a slow machine.");
        assertThat(queue.get(1).why()).containsExactly(ReviewService.QueueReason.FLAGGED);
        assertThat(queue.get(1).studentRef()).isEqualTo("Student 3f2a9c1d");
        assertThat(queue.toString()).doesNotContain("Asha");
    }

    @Test
    void confirmKeepsTheSystemStateAndResolvesTheAppeal() {
        Appeal appeal = new Appeal(500, 1, "Please look again at answer two.");
        when(appeals.findByVerdictIdInAndStatus(List.of(500L), Appeal.Status.OPEN)).thenReturn(List.of(appeal));
        when(reviews.findFirstByVerdictIdOrderByCreatedAtDescIdDesc(500L)).thenReturn(Optional.empty());

        ReviewService.HistoryLine line = service.decide(9, 500, Review.Action.CONFIRM, ScoringResult.State.SUPPORTED,
                "  The answers do not explain the join.  ");

        assertThat(line.newState()).isEqualTo(ScoringResult.State.WEAK);
        assertThat(line.note()).isEqualTo("The answers do not explain the join.");
        assertThat(appeal.getStatus()).isEqualTo(Appeal.Status.RESOLVED);
        assertThat(appeal.getReviewId()).isEqualTo(600L);
        assertThat(appeal.getResolvedAt()).isEqualTo(T0);
        verify(verdictService).refreshStatus(claim, flagged);
    }

    @Test
    void overrideIsAuditedUnderTheReviewerPseudonymWithoutTheNote() {
        service.decide(9, 500, Review.Action.OVERRIDE, ScoringResult.State.SUPPORTED, "Strong answers in person.");

        ArgumentCaptor<Object> before = ArgumentCaptor.forClass(Object.class);
        ArgumentCaptor<Object> after = ArgumentCaptor.forClass(Object.class);
        verify(audit).record(eq("99999999-0000-4000-8000-000000000009"), eq("verdict"), eq(500L),
                eq("REVIEW_OVERRIDE"), before.capture(), after.capture());
        assertThat(before.getValue()).isEqualTo(Map.of("state", "WEAK"));
        assertThat(after.getValue()).isEqualTo(Map.of("state", "SUPPORTED", "reviewId", 600L));
        assertThat(after.getValue().toString()).doesNotContain("Strong");
    }

    @Test
    void decisionRules() {
        assertProblem(() -> service.decide(9, 500, Review.Action.CONFIRM, null, "short"), "review-note");
        assertProblem(() -> service.decide(9, 500, Review.Action.OVERRIDE, null, "A long enough note."), "review-state");
        when(verdicts.findFirstByClaimIdOrderByComputedAtDescIdDesc(7L)).thenReturn(Optional.of(verdict(501, 7, T0)));
        assertProblem(() -> service.decide(9, 500, Review.Action.CONFIRM, null, "A long enough note."),
                "verdict-superseded");
        verify(reviews, never()).save(any());
    }

    @Test
    void facultyScoreAFlaggedAnswerAndTheVerdictIsRecomputed() {
        VivaAnswer answer = entity(VivaAnswer.class, 80, "questionId", 40L, "gradeStatus",
                VivaAnswer.GradeStatus.FLAGGED);
        when(answers.findById(80L)).thenReturn(Optional.of(answer));
        when(questions.findById(40L)).thenReturn(Optional.of(entity(VivaQuestion.class, 40, "sessionId", 30L)));
        when(sessions.findById(30L)).thenReturn(Optional.of(entity(VivaSession.class, 30, "claimId", 7L)));
        when(cards.card(anyLong(), anyBoolean(), anyLong())).thenReturn(new EvidenceCardService.CardView(7, "SQL",
                Claim.Level.BEGINNER, Claim.Status.UNDER_REVIEW, null, List.of(), null, List.of(), null, null, null,
                false));

        service.scoreAnswer(9, 80, 2);

        assertThat(answer.getFacultyScore()).isEqualTo(2);
        verify(verdictService).recompute(7L);
        verify(audit).record(any(), eq("viva_answer"), eq(80L), eq("FACULTY_SCORE"), any(), eq(Map.of("score", 2)));
    }

    @Test
    void gradedAnswersAreNotRescoredHere() {
        when(answers.findById(80L)).thenReturn(Optional.of(entity(VivaAnswer.class, 80, "gradeStatus",
                VivaAnswer.GradeStatus.GRADED, "llmScore", 1)));

        assertProblem(() -> service.scoreAnswer(9, 80, 3), "answer-not-flagged");
        verify(verdictService, never()).recompute(anyLong());
    }

    @Test
    void facultyCanExtendAnOpenVivaWithinTheLimit() {
        VivaSession session = entity(VivaSession.class, 30, "status", VivaSession.Status.READY);
        when(sessions.findById(30L)).thenReturn(Optional.of(session));

        assertThat(service.extendTimer(9, 30, 300)).isEqualTo(300);
        assertThat(service.extendTimer(9, 30, 300)).isEqualTo(600);
        assertProblem(() -> service.extendTimer(9, 30, 1500), "extension-range");
        assertProblem(() -> service.extendTimer(9, 30, 0), "extension-range");

        ReflectionTestUtils.setField(session, "status", VivaSession.Status.FINISHED);
        assertProblem(() -> service.extendTimer(9, 30, 60), "viva-closed");
    }

    static Verdict verdict(long id, long claimId, Instant at) {
        return entity(Verdict.class, id, "claimId", claimId, "state", ScoringResult.State.WEAK,
                "ciLow", new BigDecimal("0.10000"), "ciHigh", new BigDecimal("0.60000"), "needsReview", true,
                "computedAt", at);
    }
}
