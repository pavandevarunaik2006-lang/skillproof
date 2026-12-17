package edu.sit.skillproof.viva;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyIterable;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import edu.sit.skillproof.scoring.VerdictService;
import edu.sit.skillproof.ai.AiDtos;
import edu.sit.skillproof.ai.AiServiceClient;
import edu.sit.skillproof.audit.AuditService;
import edu.sit.skillproof.claim.Claim;
import edu.sit.skillproof.claim.ClaimRepository;
import edu.sit.skillproof.claim.EvidenceItem;
import edu.sit.skillproof.claim.EvidenceItemRepository;
import edu.sit.skillproof.common.ApiExceptionHandler.ApiException;
import edu.sit.skillproof.common.BaseEntity;
import edu.sit.skillproof.config.VivaProperties;
import edu.sit.skillproof.consent.ConsentService;
import edu.sit.skillproof.job.Job;
import edu.sit.skillproof.job.JobService;
import edu.sit.skillproof.llm.LlmUsage;
import edu.sit.skillproof.repo.SourceRepo;
import edu.sit.skillproof.repo.SourceRepoRepository;
import edu.sit.skillproof.skill.Skill;
import edu.sit.skillproof.skill.SkillRepository;
import edu.sit.skillproof.user.Role;
import edu.sit.skillproof.user.User;
import edu.sit.skillproof.user.UserRepository;
import java.lang.reflect.Constructor;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.atomic.AtomicLong;
import java.util.function.Supplier;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.http.HttpStatus;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

/** CodeViva rules (FR-CV-1..5, FR-EV-4, NFR-9, NFR-10) with in-memory repositories. */
class VivaServiceTest {

    static final long USER = 7;
    static final long CLAIM = 5;
    static final String PSEUDO = "11111111-2222-3333-4444-555555555555";
    static final VivaProperties SETTINGS = new VivaProperties(180, 5, 3, 5, 3, 3, 100);

    /** A clock the test can move forward. */
    static final class MovableClock extends Clock {
        Instant now = Instant.parse("2026-12-08T10:00:00Z");

        @Override
        public ZoneId getZone() {
            return ZoneOffset.UTC;
        }

        @Override
        public Clock withZone(ZoneId zone) {
            return this;
        }

        @Override
        public Instant instant() {
            return now;
        }
    }

    VivaSessionRepository sessions = mock(VivaSessionRepository.class);
    VivaQuestionRepository questions = mock(VivaQuestionRepository.class);
    VivaAnswerRepository answers = mock(VivaAnswerRepository.class);
    ModifyTaskRepository tasks = mock(ModifyTaskRepository.class);
    ClaimRepository claims = mock(ClaimRepository.class);
    EvidenceItemRepository evidence = mock(EvidenceItemRepository.class);
    SourceRepoRepository repos = mock(SourceRepoRepository.class);
    SkillRepository skills = mock(SkillRepository.class);
    UserRepository users = mock(UserRepository.class);
    AiServiceClient ai = mock(AiServiceClient.class);
    JobService jobs = mock(JobService.class);
    ConsentService consents = mock(ConsentService.class);
    AuditService audit = mock(AuditService.class);
    LlmUsage llm = mock(LlmUsage.class);
    MovableClock clock = new MovableClock();
    VivaService service;

    Map<Long, VivaSession> sessionRows;
    Map<Long, VivaQuestion> questionRows;
    Map<Long, VivaAnswer> answerRows;
    Map<Long, ModifyTask> taskRows;
    List<Supplier<Map<String, Object>>> queued = new ArrayList<>();
    List<EvidenceItem> claimEvidence = new ArrayList<>();
    SourceRepo repo;

    static <T> T entity(Class<T> type, long id) throws Exception {
        Constructor<T> constructor = type.getDeclaredConstructor();
        constructor.setAccessible(true);
        T value = constructor.newInstance();
        ReflectionTestUtils.setField(value, "id", id);
        return value;
    }

    @SuppressWarnings("unchecked")
    static <T extends BaseEntity> Map<Long, T> store(JpaRepository<T, Long> repository) {
        Map<Long, T> rows = new LinkedHashMap<>();
        AtomicLong ids = new AtomicLong(100);
        when(repository.save(any())).thenAnswer(i -> {
            T row = i.getArgument(0);
            if (row.getId() == null) {
                ReflectionTestUtils.setField(row, "id", ids.incrementAndGet());
            }
            rows.put(row.getId(), row);
            return row;
        });
        when(repository.saveAll(anyIterable())).thenAnswer(i -> {
            List<T> out = new ArrayList<>();
            ((Iterable<T>) i.getArgument(0)).forEach(row -> out.add(repository.save(row)));
            return out;
        });
        when(repository.findById(anyLong())).thenAnswer(i -> Optional.ofNullable(rows.get((Long) i.getArgument(0))));
        return rows;
    }

    VerdictService verdicts = mock(VerdictService.class);

    @BeforeEach
    void setUp() throws Exception {
        service = new VivaService(sessions, questions, answers, tasks, claims, evidence, repos, skills, users, ai, jobs,
                consents, audit, llm, new TransactionTemplate(mock(PlatformTransactionManager.class)), verdicts,
                SETTINGS, clock);

        sessionRows = store(sessions);
        questionRows = store(questions);
        answerRows = store(answers);
        taskRows = store(tasks);
        when(sessions.findByIdAndUserId(anyLong(), anyLong())).thenAnswer(i -> Optional.ofNullable(
                sessionRows.get((Long) i.getArgument(0))).filter(s -> s.getUserId() == (long) i.getArgument(1)));
        when(sessions.findByClaimIdAndUserIdOrderByCreatedAtDesc(anyLong(), anyLong())).thenAnswer(i ->
                sessionRows.values().stream().filter(s -> s.getClaimId() == (long) i.getArgument(0))
                        .sorted(Comparator.comparing(BaseEntity::getId).reversed()).toList());
        when(questions.findBySessionIdOrderByPositionAsc(anyLong())).thenAnswer(i -> questionRows.values().stream()
                .filter(q -> q.getSessionId() == (long) i.getArgument(0))
                .sorted(Comparator.comparingInt(VivaQuestion::getPosition)).toList());
        when(questions.findBySessionIdInOrderByIdAsc(any())).thenAnswer(i -> questionRows.values().stream()
                .filter(q -> ((Collection<?>) i.getArgument(0)).contains(q.getSessionId())).toList());
        when(answers.findByQuestionIdIn(any())).thenAnswer(i -> answerRows.values().stream()
                .filter(a -> ((Collection<?>) i.getArgument(0)).contains(a.getQuestionId())).toList());
        when(tasks.findBySessionId(anyLong())).thenAnswer(i -> taskRows.values().stream()
                .filter(t -> t.getSessionId() == (long) i.getArgument(0)).findFirst());
        when(jobs.submit(anyLong(), any(), any(), any())).thenAnswer(i -> {
            queued.add(i.getArgument(3));
            Job job = new Job(USER, i.getArgument(1), "{}");
            ReflectionTestUtils.setField(job, "id", 900L + queued.size());
            return job;
        });

        Skill skill = entity(Skill.class, 1);
        ReflectionTestUtils.setField(skill, "name", "Spring Boot");
        when(skills.findById(1L)).thenReturn(Optional.of(skill));
        Claim claim = new Claim(USER, 1, Claim.Level.INTERMEDIATE, "spring boot");
        ReflectionTestUtils.setField(claim, "id", CLAIM);
        when(claims.findByIdAndUserId(CLAIM, USER)).thenReturn(Optional.of(claim));
        when(claims.findById(CLAIM)).thenReturn(Optional.of(claim));
        User user = new User("s@x.edu", "h", Role.STUDENT, "S", null);
        ReflectionTestUtils.setField(user, "pseudoId", PSEUDO);
        when(users.findById(USER)).thenReturn(Optional.of(user));

        repo = new SourceRepo(USER, "me/shop", "main", 100);
        ReflectionTestUtils.setField(repo, "id", 3L);
        ReflectionTestUtils.setField(repo, "status", SourceRepo.Status.READY);
        when(repos.findById(3L)).thenReturn(Optional.of(repo));
        when(evidence.findByClaimIdOrderByLevelDescFilePathAsc(CLAIM)).thenAnswer(i -> claimEvidence);
        addEvidence(11, EvidenceItem.Type.CODE, "src/Api.java", 3, "0.90");
    }

    EvidenceItem addEvidence(long id, EvidenceItem.Type type, String path, int level, String share) {
        EvidenceItem item = new EvidenceItem(CLAIM, type == EvidenceItem.Type.CERTIFICATE ? null : 3L,
                type == EvidenceItem.Type.CERTIFICATE ? 9L : null, type, path, 10, 20, "RULE-" + id, level,
                share == null ? null : new BigDecimal(share));
        ReflectionTestUtils.setField(item, "id", id);
        claimEvidence.add(item);
        return item;
    }

    AiDtos.QuestionsResponse questionsFor(int count) {
        AiDtos.SnippetOut snippet = new AiDtos.SnippetOut(11, "src/Api.java", 5, 40, "class Api {}", "h".repeat(64));
        List<AiDtos.QuestionOut> list = new ArrayList<>();
        for (int n = 1; n <= count; n++) {
            list.add(new AiDtos.QuestionOut(11, "h".repeat(64), "Question " + n + "?", "src/Api.java", 10, 20));
        }
        return new AiDtos.QuestionsResponse(List.of(snippet), list, 0, List.of());
    }

    void readyTask() {
        when(ai.modifyTask(any())).thenReturn(new AiDtos.TaskResponse("READY", "src/Api.java", "Add a method.",
                "class Api {}\n", null, List.of()));
    }

    /** Starts a session and runs its preparation job. */
    long prepared(VivaSession.Mode mode, int questionCount) {
        when(ai.vivaQuestions(any())).thenReturn(questionsFor(questionCount));
        readyTask();
        long id = service.start(USER, CLAIM, mode).sessionId();
        queued.remove(0).get();
        return id;
    }

    void answerAll(long sessionId) {
        VivaService.SessionView view = service.view(USER, sessionId);
        while (view.current() != null) {
            view = service.answer(USER, sessionId, view.current().id(), "Because the controller returns 404 here.");
        }
    }

    // ------------------------------------------------------------------ choosing code (FR-CV-1, FR-EV-4)

    @Test
    void onlyStudentAuthoredCodeAtLevelTwoOrMoreIsUsed() {
        addEvidence(12, EvidenceItem.Type.CODE, "src/Low.java", 1, "0.90");        // level 1
        addEvidence(13, EvidenceItem.Type.CODE, "src/Theirs.java", 3, "0.29");     // under 30% authored
        addEvidence(14, EvidenceItem.Type.CODE, "src/Unknown.java", 3, null);      // no authorship data
        addEvidence(15, EvidenceItem.Type.MANIFEST, "pom.xml", 2, "1.00");         // not code
        addEvidence(16, EvidenceItem.Type.CODE, "src/Api.java", 2, "0.90");        // same file again
        addEvidence(17, EvidenceItem.Type.CODE, "src/Svc.java", 2, "0.30");        // exactly 30%: allowed

        assertThat(service.picks(CLAIM)).extracting(VivaService.Pick::evidenceId).containsExactly(11L, 17L);
    }

    @Test
    void atMostThreeFilesStrongestFirst() {
        addEvidence(20, EvidenceItem.Type.CODE, "src/A.java", 2, "0.95");
        addEvidence(21, EvidenceItem.Type.CODE, "src/B.java", 3, "0.40");
        addEvidence(22, EvidenceItem.Type.CODE, "src/C.java", 2, "0.50");

        assertThat(service.picks(CLAIM)).extracting(VivaService.Pick::evidenceId).containsExactly(11L, 21L, 20L);
        assertThat(service.picks(CLAIM).get(0).repoKey()).isEqualTo("repo-3");
    }

    @Test
    void codeInARepositoryThatIsNotReadyIsSkipped() {
        ReflectionTestUtils.setField(repo, "status", SourceRepo.Status.INGESTING);
        assertThat(service.picks(CLAIM)).isEmpty();
    }

    // ------------------------------------------------------------------ starting

    @Test
    void noEligibleCodeMeansNoVivaWithANeutralMessage() {
        claimEvidence.clear();
        addEvidence(30, EvidenceItem.Type.CERTIFICATE, "cert.pdf", 1, null);

        assertThatThrownBy(() -> service.start(USER, CLAIM, VivaSession.Mode.ASSESSED))
                .isInstanceOfSatisfying(ApiException.class, e -> {
                    assertThat(e.getProblemType()).isEqualTo("no-eligible-code");
                    assertThat(e.getMessage().toLowerCase()).doesNotContain("false", "cheat", "fail");
                });
        verify(jobs, never()).submit(anyLong(), any(), any(), any());
    }

    @Test
    void consentIsCheckedBeforeAnything() {
        doThrow(new ApiException(HttpStatus.FORBIDDEN, "consent-required", "t", "d"))
                .when(consents).requireActiveConsent(USER);
        assertThatThrownBy(() -> service.start(USER, CLAIM, VivaSession.Mode.PRACTICE)).isInstanceOf(ApiException.class);
        verify(evidence, never()).findByClaimIdOrderByLevelDescFilePathAsc(anyLong());
    }

    @Test
    void theDailyLlmCapStopsNewVivas() {
        doThrow(new ApiException(HttpStatus.TOO_MANY_REQUESTS, "llm-daily-cap", "t", "d"))
                .when(llm).requireWithinDailyCap(PSEUDO);
        assertThatThrownBy(() -> service.start(USER, CLAIM, VivaSession.Mode.PRACTICE))
                .isInstanceOfSatisfying(ApiException.class, e -> assertThat(e.getProblemType()).isEqualTo("llm-daily-cap"));
    }

    @Test
    void liveProofCannotBeStartedHere() {
        assertThatThrownBy(() -> service.start(USER, CLAIM, VivaSession.Mode.LIVEPROOF))
                .isInstanceOfSatisfying(ApiException.class, e -> assertThat(e.getProblemType()).isEqualTo("bad-viva-mode"));
    }

    @Test
    void oneAssessedVivaPerClaimButAnUnfinishedOneIsResumed() {
        long first = prepared(VivaSession.Mode.ASSESSED, 3);

        assertThat(service.start(USER, CLAIM, VivaSession.Mode.ASSESSED)).isEqualTo(new VivaService.StartResult(first, null));

        answerAll(first);
        service.finish(USER, first);
        assertThatThrownBy(() -> service.start(USER, CLAIM, VivaSession.Mode.ASSESSED))
                .isInstanceOfSatisfying(ApiException.class, e -> assertThat(e.getProblemType()).isEqualTo("viva-already-taken"));
        assertThat(service.start(USER, CLAIM, VivaSession.Mode.PRACTICE).sessionId()).isNotEqualTo(first);
    }

    // ------------------------------------------------------------------ preparing (FR-CV-1, NFR-9)

    @Test
    void preparedQuestionsKeepTheirCodeAndHash() {
        long id = prepared(VivaSession.Mode.ASSESSED, 4);

        List<VivaQuestion> saved = questions.findBySessionIdOrderByPositionAsc(id);
        assertThat(saved).extracting(VivaQuestion::getPosition).containsExactly(1, 2, 3, 4);
        assertThat(saved.get(0).getSnippetText()).isEqualTo("class Api {}");
        assertThat(saved.get(0).getSnippetHash()).hasSize(64);
        assertThat(saved.get(0).getTimeLimitS()).isEqualTo(180);
        assertThat(sessionRows.get(id).getStatus()).isEqualTo(VivaSession.Status.READY);
        assertThat(tasks.findBySessionId(id).orElseThrow().getStatus()).isEqualTo(ModifyTask.Status.READY);
    }

    @Test
    void earlierQuestionsAreReusedWhenGenerationFails() {
        long first = prepared(VivaSession.Mode.PRACTICE, 3);
        when(ai.vivaQuestions(any())).thenThrow(new ApiException(HttpStatus.SERVICE_UNAVAILABLE,
                "ai-service-unavailable", "t", "d"));

        long second = service.start(USER, CLAIM, VivaSession.Mode.PRACTICE).sessionId();
        queued.remove(0).get();

        List<VivaQuestion> reused = questions.findBySessionIdOrderByPositionAsc(second);
        assertThat(reused).hasSize(3).allMatch(VivaQuestion::isFromCache);
        assertThat(reused).extracting(VivaQuestion::getPromptText)
                .containsExactlyElementsOf(questions.findBySessionIdOrderByPositionAsc(first).stream()
                        .map(VivaQuestion::getPromptText).toList());
    }

    @Test
    void tooFewQuestionsAndNothingCachedFailsTheSession() {
        when(ai.vivaQuestions(any())).thenReturn(questionsFor(2));

        long id = service.start(USER, CLAIM, VivaSession.Mode.ASSESSED).sessionId();
        queued.remove(0).get();

        assertThat(sessionRows.get(id).getStatus()).isEqualTo(VivaSession.Status.FAILED);
        assertThat(tasks.findBySessionId(id).orElseThrow().getStatus()).isEqualTo(ModifyTask.Status.UNAVAILABLE);
        // A failed assessed viva does not use up the student's one attempt.
        when(ai.vivaQuestions(any())).thenReturn(questionsFor(3));
        assertThat(service.start(USER, CLAIM, VivaSession.Mode.ASSESSED).sessionId()).isNotEqualTo(id);
    }

    @Test
    void aTaskTheSandboxCouldNotVerifyIsUnavailableNotFailed() {
        when(ai.vivaQuestions(any())).thenReturn(questionsFor(3));
        when(ai.modifyTask(any())).thenReturn(new AiDtos.TaskResponse("UNAVAILABLE", "src/Api.java", null, null,
                "This file type has no test runner yet.", List.of()));

        long id = service.start(USER, CLAIM, VivaSession.Mode.ASSESSED).sessionId();
        queued.remove(0).get();

        ModifyTask task = tasks.findBySessionId(id).orElseThrow();
        assertThat(task.getStatus()).isEqualTo(ModifyTask.Status.UNAVAILABLE);
        assertThat(task.getPassed()).isNull();
    }

    // ------------------------------------------------------------------ answering (FR-CV-2)

    @Test
    void questionsAreAnsweredInOrder() {
        long id = prepared(VivaSession.Mode.ASSESSED, 3);
        VivaService.SessionView view = service.view(USER, id);
        long second = questions.findBySessionIdOrderByPositionAsc(id).get(1).getId();

        assertThat(view.current().position()).isEqualTo(1);
        assertThatThrownBy(() -> service.answer(USER, id, second, "x"))
                .isInstanceOfSatisfying(ApiException.class, e -> assertThat(e.getProblemType()).isEqualTo("not-current-question"));
    }

    @ParameterizedTest(name = "answered after {0}s -> late={1}")
    @CsvSource({"10, false", "180, false", "185, false", "186, true", "600, true"})
    void lateAnswersAreKeptAndFlagged(long secondsAfterShown, boolean late) {
        long id = prepared(VivaSession.Mode.ASSESSED, 3);
        VivaService.SessionView view = service.view(USER, id);
        assertThat(view.current().secondsLeft()).isEqualTo(180);

        clock.now = clock.now.plusSeconds(secondsAfterShown);
        service.answer(USER, id, view.current().id(), "Some answer text.");

        VivaAnswer saved = answerRows.values().iterator().next();
        assertThat(saved.isLate()).isEqualTo(late);
        assertThat(saved.getAnswerText()).isEqualTo("Some answer text.");
    }

    @Test
    void theTimerStartsWhenTheQuestionIsFirstShown() {
        long id = prepared(VivaSession.Mode.ASSESSED, 3);
        clock.now = clock.now.plusSeconds(500); // time spent before opening the question does not count

        VivaService.SessionView first = service.view(USER, id);
        clock.now = clock.now.plusSeconds(60);
        VivaService.SessionView again = service.view(USER, id);

        assertThat(first.current().secondsLeft()).isEqualTo(180);
        assertThat(again.current().secondsLeft()).isEqualTo(120);
        assertThat(again.current().deadline()).isEqualTo(first.current().deadline());
    }

    // ------------------------------------------------------------------ grading (FR-CV-3, F3, NFR-9)

    @Test
    void aValidGradeIsStoredWithItsQuote() {
        long id = prepared(VivaSession.Mode.ASSESSED, 3);
        service.answer(USER, id, service.view(USER, id).current().id(), "It returns 404. That hides the id.");
        when(ai.grade(any())).thenReturn(new AiDtos.GradeResponse("GRADED", 3, "It returns 404.", "Names a consequence.",
                null, List.of(new AiDtos.LlmCall("viva_grade", "m", "a".repeat(64), 1, 1, 1, true))));

        queued.remove(0).get();

        VivaAnswer graded = answerRows.values().iterator().next();
        assertThat(graded.getGradeStatus()).isEqualTo(VivaAnswer.GradeStatus.GRADED);
        assertThat(graded.getLlmScore()).isEqualTo(3);
        assertThat(graded.getLlmQuote()).isEqualTo("It returns 404.");
        verify(llm, org.mockito.Mockito.atLeastOnce()).log(any(), org.mockito.ArgumentMatchers.eq(PSEUDO));
    }

    @Test
    void anInvalidGradeOrAnUnreachableGraderFlagsTheAnswer() {
        long id = prepared(VivaSession.Mode.ASSESSED, 3);
        answerAll(id);
        when(ai.grade(any()))
                .thenReturn(new AiDtos.GradeResponse("FLAGGED", null, null, null, "quote is not in the answer", List.of()))
                .thenThrow(new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "ai-service-unavailable", "t", "d"))
                .thenReturn(new AiDtos.GradeResponse("GRADED", null, null, null, null, List.of()));

        queued.remove(0).get();
        queued.remove(0).get();
        queued.remove(0).get();

        assertThat(answerRows.values()).extracting(VivaAnswer::getGradeStatus).containsOnly(VivaAnswer.GradeStatus.FLAGGED);
        assertThat(answerRows.values()).extracting(VivaAnswer::getLlmScore).containsOnlyNulls();
    }

    // ------------------------------------------------------------------ modify task (FR-CV-4)

    @Test
    void theModifyTaskOpensOnlyAfterEveryAnswer() {
        long id = prepared(VivaSession.Mode.ASSESSED, 3);
        assertThat(service.view(USER, id).modify()).isNull();
        assertThatThrownBy(() -> service.submitModify(USER, id, "x"))
                .isInstanceOfSatisfying(ApiException.class, e -> assertThat(e.getProblemType()).isEqualTo("questions-first"));

        answerAll(id);
        VivaService.ModifyView modify = service.view(USER, id).modify();
        assertThat(modify.status()).isEqualTo(ModifyTask.Status.READY);
        assertThat(modify.instruction()).isEqualTo("Add a method.");
        assertThat(modify.original()).isEqualTo("class Api {}\n");
    }

    @Test
    void anAssessedSubmissionRunsOnceAndHidesTheTestOutput() {
        long id = prepared(VivaSession.Mode.ASSESSED, 3);
        answerAll(id);
        queued.clear(); // grading jobs are not under test here
        when(ai.modifyRun(any())).thenReturn(new AiDtos.RunResponse("failed", false, "Some hidden tests did not pass.",
                "expected 42 but was 0", "--- a\n+++ b\n", "task-1/runs/run-1.log"));

        service.submitModify(USER, id, "class Api { int spDouble(int v) { return 0; } }");
        queued.remove(0).get();

        VivaService.ModifyView modify = service.view(USER, id).modify();
        assertThat(modify.passed()).isFalse();
        assertThat(modify.summary()).isEqualTo("Some hidden tests did not pass.");
        assertThat(modify.output()).isNull();
        assertThat(modify.original()).isNull();
        ModifyTask stored = tasks.findBySessionId(id).orElseThrow();
        assertThat(stored.getPatchText()).isEqualTo("--- a\n+++ b\n");
        assertThat(stored.getRunLogRef()).isEqualTo("task-1/runs/run-1.log");
        assertThatThrownBy(() -> service.submitModify(USER, id, "again"))
                .isInstanceOfSatisfying(ApiException.class, e -> assertThat(e.getProblemType()).isEqualTo("modify-not-open"));
    }

    @Test
    void practiceShowsTheOutputAndAllowsAnotherTry() {
        long id = prepared(VivaSession.Mode.PRACTICE, 3);
        answerAll(id);
        queued.clear();
        when(ai.modifyRun(any())).thenReturn(new AiDtos.RunResponse("failed", false, "Some hidden tests did not pass.",
                "expected 42", "", "r1"));
        service.submitModify(USER, id, "first try");
        queued.remove(0).get();

        assertThat(service.view(USER, id).modify().output()).isEqualTo("expected 42");
        service.submitModify(USER, id, "second try");
        assertThat(tasks.findBySessionId(id).orElseThrow().getStatus()).isEqualTo(ModifyTask.Status.RUNNING);
    }

    @Test
    void aSandboxOutageLetsTheStudentSubmitAgain() {
        long id = prepared(VivaSession.Mode.ASSESSED, 3);
        answerAll(id);
        queued.clear();
        when(ai.modifyRun(any())).thenThrow(new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "sandbox-unavailable",
                "t", "d"));

        service.submitModify(USER, id, "content");
        queued.remove(0).get();

        ModifyTask task = tasks.findBySessionId(id).orElseThrow();
        assertThat(task.getStatus()).isEqualTo(ModifyTask.Status.READY);
        assertThat(task.getPassed()).isNull();
        assertThat(task.getRunStatus()).isEqualTo("error");
    }

    // ------------------------------------------------------------------ finishing and results

    @Test
    void feedbackIsShownOnlyAfterTheVivaIsFinished() {
        long id = prepared(VivaSession.Mode.ASSESSED, 3);
        answerAll(id);
        assertThat(service.view(USER, id).results()).isEmpty();

        VivaService.SessionView finished = service.finish(USER, id);

        assertThat(finished.status()).isEqualTo(VivaSession.Status.FINISHED);
        assertThat(finished.results()).hasSize(3).allMatch(r -> r.answer() != null);
        assertThat(finished.current()).isNull();
        assertThatThrownBy(() -> service.answer(USER, id, 1, "late"))
                .isInstanceOfSatisfying(ApiException.class, e -> assertThat(e.getProblemType()).isEqualTo("viva-not-open"));
    }

    @Test
    void aVivaCannotBeFinishedWithUnansweredQuestions() {
        long id = prepared(VivaSession.Mode.ASSESSED, 3);
        assertThatThrownBy(() -> service.finish(USER, id))
                .isInstanceOfSatisfying(ApiException.class, e -> assertThat(e.getProblemType()).isEqualTo("questions-first"));
    }

    @Test
    void anotherStudentsVivaIsNotFound() {
        long id = prepared(VivaSession.Mode.ASSESSED, 3);
        assertThatThrownBy(() -> service.view(99, id))
                .isInstanceOfSatisfying(ApiException.class, e -> assertThat(e.getStatus()).isEqualTo(HttpStatus.NOT_FOUND));
    }
}
