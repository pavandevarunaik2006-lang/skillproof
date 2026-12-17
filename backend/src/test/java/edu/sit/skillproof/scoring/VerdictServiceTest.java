package edu.sit.skillproof.scoring;

import static edu.sit.skillproof.TestEntities.entity;
import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.fasterxml.jackson.databind.ObjectMapper;
import edu.sit.skillproof.audit.AuditService;
import edu.sit.skillproof.claim.Claim;
import edu.sit.skillproof.claim.ClaimRepository;
import edu.sit.skillproof.claim.EvidenceItem;
import edu.sit.skillproof.claim.EvidenceItemRepository;
import edu.sit.skillproof.review.Appeal;
import edu.sit.skillproof.review.AppealRepository;
import edu.sit.skillproof.review.ReviewRepository;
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
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import org.springframework.context.ApplicationEventPublisher;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.mockito.ArgumentCaptor;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

/** FR-EC-1, FR-EC-3, NFR-7: inputs come from stored records; a verdict row is added only when they change. */
class VerdictServiceTest {

    static final Instant NOW = Instant.parse("2026-12-08T10:00:00Z");

    ClaimRepository claims = mock(ClaimRepository.class);
    EvidenceItemRepository evidence = mock(EvidenceItemRepository.class);
    VivaSessionRepository sessions = mock(VivaSessionRepository.class);
    VivaQuestionRepository questions = mock(VivaQuestionRepository.class);
    VivaAnswerRepository answers = mock(VivaAnswerRepository.class);
    ModifyTaskRepository tasks = mock(ModifyTaskRepository.class);
    VerdictRepository verdicts = mock(VerdictRepository.class);
    ReviewRepository reviews = mock(ReviewRepository.class);
    AppealRepository appeals = mock(AppealRepository.class);
    AuditService audit = mock(AuditService.class);
    ApplicationEventPublisher events = mock(ApplicationEventPublisher.class);

    VerdictService service;
    Claim claim;
    List<VivaAnswer> answerRows = new ArrayList<>();

    @BeforeEach
    void setUp() {
        service = new VerdictService(claims, evidence, sessions, questions, answers, tasks, verdicts, reviews,
                appeals, audit, new ObjectMapper(), new TransactionTemplate(mock(PlatformTransactionManager.class)),
                EvidenceScorerTest.RULES, Clock.fixed(NOW, ZoneOffset.UTC), events);
        claim = entity(Claim.class, 7, "userId", 1L, "claimedLevel", Claim.Level.INTERMEDIATE, "analyzedAt", NOW,
                "status", Claim.Status.PENDING);
        when(claims.findById(7L)).thenReturn(Optional.of(claim));
        when(evidence.findByClaimIdOrderByLevelDescFilePathAsc(7L)).thenReturn(List.of(
                entity(EvidenceItem.class, 900, "claimId", 7L, "type", EvidenceItem.Type.CODE, "level", 3),
                entity(EvidenceItem.class, 901, "claimId", 7L, "type", EvidenceItem.Type.MANIFEST, "level", 1)));
        when(verdicts.findFirstByClaimIdOrderByComputedAtDescIdDesc(7L)).thenReturn(Optional.empty());
        when(verdicts.save(any())).thenAnswer(i -> {
            Verdict v = i.getArgument(0);
            ReflectionTestUtils.setField(v, "id", 500L);
            return v;
        });
        when(answers.findByQuestionIdIn(any())).thenReturn(answerRows);
    }

    @Test
    void noVerdictBeforeClaimCheckHasRun() {
        ReflectionTestUtils.setField(claim, "analyzedAt", null);

        assertThat(service.recompute(7)).isEmpty();
        verify(verdicts, never()).save(any());
    }

    @Test
    void codeOnlyGivesAnInsufficientVerdictWithItsSources() {
        Verdict v = service.recompute(7).orElseThrow();

        assertThat(v.getState()).isEqualTo(ScoringResult.State.INSUFFICIENT);
        assertThat(v.getLadderLevel()).isEqualTo(3);
        assertThat(v.getRulesVersion()).isEqualTo("rules-v1");
        assertThat(v.getReasons()).isEqualTo("[\"R1_FEW_OBSERVATIONS\"]");
        assertThat(v.getObservations()).contains("\"kind\":\"CODE\"").contains("\"sourceId\":900");
        assertThat(claim.getStatus()).isEqualTo(Claim.Status.ASSESSED);
        verify(audit).record(isNull(), eq("verdict"), eq(500L), eq("COMPUTE"), isNull(), any());
    }

    @Test
    void anAssessedVivaAndAPassedTaskCount() {
        finishedViva(graded(2), graded(2), graded(2));
        task("passed", true);

        Verdict v = service.recompute(7).orElseThrow();

        // case A of the SciPy table
        assertThat(v.getState()).isEqualTo(ScoringResult.State.WEAK);
        assertThat(v.getCiLow()).isEqualByComparingTo("0.47930");
        assertThat(v.getSessionId()).isEqualTo(30L);
        assertThat(v.isNeedsReview()).isTrue();
        assertThat(claim.getStatus()).isEqualTo(Claim.Status.UNDER_REVIEW);
    }

    @Test
    void waitsWhileAGradeIsPending() {
        finishedViva(graded(3), pending());

        assertThat(service.recompute(7)).isEmpty();
        verify(verdicts, never()).save(any());
    }

    @Test
    void waitsWhileTheTestsRun() {
        finishedViva(graded(3), graded(3), graded(3));
        ModifyTask running = entity(ModifyTask.class, 60, "sessionId", 30L, "status", ModifyTask.Status.RUNNING);
        when(tasks.findBySessionId(30L)).thenReturn(Optional.of(running));

        assertThat(service.recompute(7)).isEmpty();
    }

    @Test
    void aFlaggedAnswerWithoutAFacultyScoreIsNotAnObservationButNeedsReview() {
        finishedViva(graded(3), graded(3), flagged(null));

        Verdict v = service.recompute(7).orElseThrow();

        assertThat(v.getReasons()).contains("F3_GRADE_NEEDS_FACULTY");
        assertThat(v.getObservations()).doesNotContain("\"sourceId\":82");
    }

    @Test
    void aFacultyScoreReplacesAFlaggedGrade() {
        finishedViva(graded(3), graded(3), flagged(3));

        Verdict v = service.recompute(7).orElseThrow();

        assertThat(v.getReasons()).doesNotContain("F3");
        assertThat(v.getObservations()).contains("\"sourceId\":82");
    }

    @Test
    void sameInputsAddNoRow() {
        Verdict first = service.recompute(7).orElseThrow();
        when(verdicts.findFirstByClaimIdOrderByComputedAtDescIdDesc(7L)).thenReturn(Optional.of(first));

        assertThat(service.recompute(7)).isEmpty();
        verify(verdicts).save(any());
    }

    @Test
    void openAppealsMoveToTheNewVerdict() {
        Verdict old = entity(Verdict.class, 400, "claimId", 7L, "inputsHash", "x".repeat(64),
                "state", ScoringResult.State.WEAK, "ciLow", BigDecimal.ZERO,
                "ciHigh", BigDecimal.ONE, "rulesVersion", "rules-v1");
        when(verdicts.findFirstByClaimIdOrderByComputedAtDescIdDesc(7L)).thenReturn(Optional.of(old));
        Appeal appeal = new Appeal(400, 1, "My modify task timed out because the sandbox was slow.");
        when(appeals.findByVerdictIdInAndStatus(List.of(400L), Appeal.Status.OPEN)).thenReturn(List.of(appeal));
        when(appeals.existsByVerdictIdAndStatus(500L, Appeal.Status.OPEN)).thenReturn(true);

        service.recompute(7);

        assertThat(appeal.getVerdictId()).isEqualTo(500L);
        assertThat(claim.getStatus()).isEqualTo(Claim.Status.UNDER_REVIEW);
        ArgumentCaptor<Object> oldValue = ArgumentCaptor.forClass(Object.class);
        verify(audit).record(isNull(), eq("verdict"), eq(500L), eq("COMPUTE"), oldValue.capture(), any());
        assertThat(oldValue.getValue().toString()).contains("verdictId=400");
    }

    @Test
    void aReviewedFlaggedVerdictIsAssessed() {
        finishedViva(graded(2), graded(2), graded(2));
        task("passed", true);
        when(reviews.existsByVerdictId(anyLong())).thenReturn(true);

        service.recompute(7);

        assertThat(claim.getStatus()).isEqualTo(Claim.Status.ASSESSED);
    }

    @ParameterizedTest(name = "run {0}, passed {1} -> {2}")
    @CsvSource({"passed, true, PASS", "failed, false, FAIL", "timeout, false, FAIL", "error, false, NONE"})
    void onlyARealRunIsAnObservation(String run, boolean passed, String expected) {
        ModifyTask done = entity(ModifyTask.class, 60, "sessionId", 30L, "status", ModifyTask.Status.DONE,
                "runStatus", run, "passed", passed);

        ScoringInput.ModifyOutcome outcome = VerdictService.outcome(done);

        switch (expected) {
            case "PASS" -> assertThat(outcome.passed()).isTrue();
            case "FAIL" -> assertThat(outcome.passed()).isFalse();
            default -> assertThat(outcome).isNull();
        }
    }

    @Test
    void anUnavailableTaskIsNotAnObservation() {
        ModifyTask none = entity(ModifyTask.class, 60, "sessionId", 30L, "status", ModifyTask.Status.UNAVAILABLE);

        assertThat(VerdictService.outcome(none)).isNull();
    }

    // ------------------------------------------------------------------ fixtures

    private void finishedViva(VivaAnswer... list) {
        VivaSession session = entity(VivaSession.class, 30, "claimId", 7L, "mode", VivaSession.Mode.ASSESSED,
                "status", VivaSession.Status.FINISHED);
        when(sessions.findFirstByClaimIdAndModeAndStatusOrderByFinishedAtDescIdDesc(7L, VivaSession.Mode.ASSESSED,
                VivaSession.Status.FINISHED)).thenReturn(Optional.of(session));
        List<VivaQuestion> qs = new ArrayList<>();
        for (int i = 0; i < list.length; i++) {
            qs.add(entity(VivaQuestion.class, 40 + i, "sessionId", 30L, "position", i));
        }
        when(questions.findBySessionIdOrderByPositionAsc(30L)).thenReturn(qs);
        answerRows.addAll(List.of(list));
        when(tasks.findBySessionId(30L)).thenReturn(Optional.empty());
    }

    private void task(String run, boolean passed) {
        when(tasks.findBySessionId(30L)).thenReturn(Optional.of(entity(ModifyTask.class, 60, "sessionId", 30L,
                "status", ModifyTask.Status.DONE, "runStatus", run, "passed", passed)));
    }

    private VivaAnswer graded(int score) {
        return entity(VivaAnswer.class, 80 + nextAnswer++, "gradeStatus",
                VivaAnswer.GradeStatus.GRADED, "llmScore", score);
    }

    private VivaAnswer pending() {
        return entity(VivaAnswer.class, 80 + nextAnswer++, "gradeStatus", VivaAnswer.GradeStatus.PENDING);
    }

    private VivaAnswer flagged(Integer facultyScore) {
        return entity(VivaAnswer.class, 80 + nextAnswer++, "gradeStatus", VivaAnswer.GradeStatus.FLAGGED,
                "facultyScore", facultyScore);
    }

    @Test
    void aLiveProofSessionNeverChangesTheClaimVerdict() {
        when(sessions.findById(31L)).thenReturn(Optional.of(entity(VivaSession.class, 31, "claimId", 7L,
                "mode", VivaSession.Mode.LIVEPROOF, "status", VivaSession.Status.FINISHED)));

        assertThat(service.recomputeForSession(31)).isEmpty();

        verify(events).publishEvent(new VerdictService.LiveProofSessionChanged(31));
        verify(verdicts, never()).save(any());
    }

    private int nextAnswer;
}
