package edu.sit.skillproof.review;

import static edu.sit.skillproof.TestEntities.assertProblem;
import static edu.sit.skillproof.TestEntities.entity;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.fasterxml.jackson.databind.ObjectMapper;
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
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

/** FR-EC-2 (the card and its sources) and FR-EC-4 (request for review). */
class EvidenceCardServiceTest {

    ClaimRepository claims = mock(ClaimRepository.class);
    SkillRepository skills = mock(SkillRepository.class);
    VerdictRepository verdicts = mock(VerdictRepository.class);
    VerdictService verdictService = mock(VerdictService.class);
    ReviewRepository reviews = mock(ReviewRepository.class);
    AppealRepository appeals = mock(AppealRepository.class);
    VivaQuestionRepository questions = mock(VivaQuestionRepository.class);
    VivaAnswerRepository answers = mock(VivaAnswerRepository.class);
    ModifyTaskRepository tasks = mock(ModifyTaskRepository.class);
    UserRepository users = mock(UserRepository.class);
    AuditService audit = mock(AuditService.class);

    EvidenceCardService service = new EvidenceCardService(claims, skills, verdicts, verdictService, reviews, appeals,
            questions, answers, tasks, users, audit, new ObjectMapper(),
            new TransactionTemplate(mock(PlatformTransactionManager.class)));

    Claim claim = entity(Claim.class, 7, "userId", 1L, "skillId", 2L, "claimedLevel", Claim.Level.BEGINNER,
            "status", Claim.Status.UNDER_REVIEW);
    Verdict verdict = entity(Verdict.class, 500, "claimId", 7L, "sessionId", 30L, "state", ScoringResult.State.WEAK,
            "pointEstimate", new BigDecimal("0.75000"), "ciLow", new BigDecimal("0.47930"),
            "ciHigh", new BigDecimal("0.94662"), "threshold", new BigDecimal("0.50"), "ladderLevel", 5,
            "needsReview", true, "reasons", "[\"R3_INTERVAL_BELOW_THRESHOLD\",\"F1_WIDE_INTERVAL\"]",
            "observations", "[{\"kind\":\"CODE\",\"score\":1.00000,\"sourceId\":900},"
                    + "{\"kind\":\"VIVA_ANSWER\",\"score\":0.66667,\"sourceId\":80}]",
            "rulesVersion", "rules-v1", "inputsHash", "a".repeat(64), "computedAt", Instant.parse("2026-12-08T10:00:00Z"));

    @BeforeEach
    void setUp() {
        when(claims.findById(7L)).thenReturn(Optional.of(claim));
        when(claims.findByIdAndUserId(7L, 1L)).thenReturn(Optional.of(claim));
        when(skills.findById(2L)).thenReturn(Optional.of(entity(Skill.class, 2, "name", "SQL")));
        when(verdicts.findById(500L)).thenReturn(Optional.of(verdict));
        when(verdicts.findFirstByClaimIdOrderByComputedAtDescIdDesc(7L)).thenReturn(Optional.of(verdict));
        when(reviews.findFirstByVerdictIdOrderByCreatedAtDescIdDesc(500L)).thenReturn(Optional.empty());
        when(appeals.findFirstByVerdictIdInOrderByCreatedAtDescIdDesc(List.of(500L))).thenReturn(Optional.empty());
        when(questions.findBySessionIdOrderByPositionAsc(30L)).thenReturn(List.of(
                entity(VivaQuestion.class, 40, "sessionId", 30L, "position", 0, "promptText", "Why a JOIN here?",
                        "filePath", "db.py", "lineStart", 3, "lineEnd", 9),
                entity(VivaQuestion.class, 41, "sessionId", 30L, "position", 1, "promptText", "Why commit?",
                        "filePath", "db.py", "lineStart", 10, "lineEnd", 12)));
        when(answers.findByQuestionIdIn(List.of(40L, 41L))).thenReturn(List.of(
                entity(VivaAnswer.class, 80, "questionId", 40L, "gradeStatus", VivaAnswer.GradeStatus.GRADED,
                        "llmScore", 2),
                entity(VivaAnswer.class, 81, "questionId", 41L, "gradeStatus", VivaAnswer.GradeStatus.FLAGGED)));
        when(tasks.findBySessionId(30L)).thenReturn(Optional.of(entity(ModifyTask.class, 60, "status",
                ModifyTask.Status.DONE, "runStatus", "failed", "runSummary", "Some hidden tests did not pass",
                "runOutput", "FAILED test_join")));
        when(appeals.save(any())).thenAnswer(i -> {
            Appeal a = i.getArgument(0);
            ReflectionTestUtils.setField(a, "id", 70L);
            return a;
        });
    }

    @Test
    void theCardShowsEveryObservationWithItsSource() {
        EvidenceCardService.CardView card = service.card(1, false, 7);

        assertThat(card.skillName()).isEqualTo("SQL");
        assertThat(card.status()).isEqualTo(Claim.Status.UNDER_REVIEW);
        assertThat(card.verdict().reasons()).containsExactly("R3_INTERVAL_BELOW_THRESHOLD", "F1_WIDE_INTERVAL");
        assertThat(card.observations()).extracting(EvidenceCardService.ObservationView::sourceId).containsExactly(900L, 80L);
        assertThat(card.answers()).extracting(EvidenceCardService.AnswerLine::scoredBy)
                .containsExactly("LLM", "AWAITING_FACULTY");
        assertThat(card.canAppeal()).isTrue();
    }

    @Test
    void assessedTestOutputIsNotOnTheCard() {
        EvidenceCardService.CardView card = service.card(1, false, 7);

        // D36: only the summary; the output would reveal the hidden tests
        assertThat(card.modify().summary()).isEqualTo("Some hidden tests did not pass");
        assertThat(card.modify().toString()).doesNotContain("FAILED test_join");
    }

    @Test
    void aFacultyDecisionIsShownBesideTheSystemState() {
        when(reviews.findFirstByVerdictIdOrderByCreatedAtDescIdDesc(500L)).thenReturn(Optional.of(
                new Review(500, 9, Review.Action.OVERRIDE, ScoringResult.State.SUPPORTED, "Strong answers in person.")));

        EvidenceCardService.CardView card = service.card(1, false, 7);

        assertThat(card.verdict().systemState()).isEqualTo(ScoringResult.State.WEAK);
        assertThat(card.verdict().state()).isEqualTo(ScoringResult.State.SUPPORTED);
        assertThat(card.review().note()).isEqualTo("Strong answers in person.");
    }

    @Test
    void noVerdictYetGivesAnEmptyCard() {
        when(verdicts.findFirstByClaimIdOrderByComputedAtDescIdDesc(7L)).thenReturn(Optional.empty());

        EvidenceCardService.CardView card = service.card(1, false, 7);

        assertThat(card.verdict()).isNull();
        assertThat(card.canAppeal()).isFalse();
    }

    @Test
    void studentsCannotSeeOtherStudentsCards() {
        assertThatThrownBy(() -> service.card(2, false, 7)).isInstanceOfSatisfying(ApiException.class,
                e -> assertThat(e.getStatus()).isEqualTo(HttpStatus.NOT_FOUND));
        assertThat(service.card(99, true, 7).canAppeal()).isFalse();
    }

    @Test
    void anAppealIsRecordedAndTheClaimGoesUnderReview() {
        EvidenceCardService.AppealView view = service.appeal(1, 500, "  The modify task timed out on a slow run.  ");

        assertThat(view.status()).isEqualTo(Appeal.Status.OPEN);
        assertThat(view.reason()).isEqualTo("The modify task timed out on a slow run.");
        verify(audit).record(any(), eq("appeal"), eq(70L), eq("OPEN"), any(), any());
        verify(verdictService).refreshStatus(claim, verdict);
    }

    @Test
    void appealRules() {
        assertProblem(() -> service.appeal(1, 500, "too short"), "appeal-reason");
        assertProblem(() -> service.appeal(2, 500, "Someone else's verdict, long enough text."), "verdict-not-found");

        when(appeals.findFirstByVerdictIdInOrderByCreatedAtDescIdDesc(List.of(500L)))
                .thenReturn(Optional.of(new Appeal(500, 1, "an earlier request for review")));
        assertProblem(() -> service.appeal(1, 500, "A second request for the same verdict."), "appeal-exists");

        Verdict newer = entity(Verdict.class, 501, "claimId", 7L);
        when(verdicts.findFirstByClaimIdOrderByComputedAtDescIdDesc(7L)).thenReturn(Optional.of(newer));
        assertProblem(() -> service.appeal(1, 500, "An appeal against an old verdict."), "verdict-superseded");
        verify(appeals, never()).save(any());
    }
}
