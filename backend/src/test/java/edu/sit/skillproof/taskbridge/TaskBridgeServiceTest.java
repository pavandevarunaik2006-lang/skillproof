package edu.sit.skillproof.taskbridge;

import static edu.sit.skillproof.TestEntities.assertProblem;
import static edu.sit.skillproof.TestEntities.entity;
import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyMap;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import edu.sit.skillproof.ai.AiDtos;
import edu.sit.skillproof.ai.AiServiceClient;
import edu.sit.skillproof.common.ApiExceptionHandler.ApiException;
import edu.sit.skillproof.graph.SkillGraphService;
import edu.sit.skillproof.job.Job;
import edu.sit.skillproof.job.JobService;
import edu.sit.skillproof.llm.LlmUsage;
import edu.sit.skillproof.skill.Skill;
import edu.sit.skillproof.skill.SkillRepository;
import edu.sit.skillproof.user.User;
import edu.sit.skillproof.user.UserRepository;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.function.Supplier;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.http.HttpStatus;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

/** FR-TB-2, D50: only sandbox-checked challenges are shown; attempts are practice only. */
class TaskBridgeServiceTest {

    static final Instant NOW = Instant.parse("2026-12-17T10:00:00Z");

    SkillGraphService graph = mock(SkillGraphService.class);
    SkillRepository skills = mock(SkillRepository.class);
    ChallengeRepository challenges = mock(ChallengeRepository.class);
    ChallengeAttemptRepository attempts = mock(ChallengeAttemptRepository.class);
    UserRepository users = mock(UserRepository.class);
    AiServiceClient ai = mock(AiServiceClient.class);
    JobService jobs = mock(JobService.class);
    LlmUsage llm = mock(LlmUsage.class);

    TaskBridgeService service = new TaskBridgeService(graph, skills, challenges, attempts, users, ai, jobs, llm,
            new TransactionTemplate(mock(PlatformTransactionManager.class)), Clock.fixed(NOW, ZoneOffset.UTC));

    Skill sql = entity(Skill.class, 5, "code", "sql", "name", "SQL");
    List<Challenge> stored = new ArrayList<>();

    @BeforeEach
    void setUp() {
        when(skills.findByCode("sql")).thenReturn(Optional.of(sql));
        when(skills.findById(5L)).thenReturn(Optional.of(sql));
        when(users.findById(1L)).thenReturn(Optional.of(entity(User.class, 1, "pseudoId", "p-1")));
        when(challenges.findBySkillIdAndLanguageOrderByIdAsc(5L, "python")).thenAnswer(i -> List.copyOf(stored));
        when(challenges.save(any())).thenAnswer(i -> {
            Challenge c = i.getArgument(0);
            if (c.getId() == null) {
                ReflectionTestUtils.setField(c, "id", 100L + stored.size());
                ReflectionTestUtils.setField(c, "createdAt", NOW);
                stored.add(c);
            }
            return c;
        });
        when(challenges.findById(anyLong())).thenAnswer(i -> stored.stream()
                .filter(c -> c.getId().equals(i.getArgument(0))).findFirst());
        when(jobs.submit(anyLong(), any(), anyMap(), any())).thenReturn(entity(Job.class, 900));
        when(attempts.save(any())).thenAnswer(i -> {
            ChallengeAttempt a = i.getArgument(0);
            if (a.getId() == null) {
                ReflectionTestUtils.setField(a, "id", 70L);
            }
            return a;
        });
    }

    private Challenge readyChallenge(long id) {
        Challenge c = entity(Challenge.class, id, "skillId", 5L, "language", "python", "seed", "s",
                "status", Challenge.Status.GENERATING, "createdAt", NOW);
        c.ready("Top customers", "Write top_customers...", "reports.py", "def top_customers(conn, n):\n    return []\n",
                "test_reports.py", "from reports import top_customers\n", "# REFERENCE_ONLY\n");
        stored.add(c);
        return c;
    }

    @SuppressWarnings("unchecked")
    private Supplier<Map<String, Object>> submittedWork(Job.Type type) {
        ArgumentCaptor<Supplier<Map<String, Object>>> work = ArgumentCaptor.forClass(Supplier.class);
        verify(jobs).submit(eq(1L), eq(type), anyMap(), work.capture());
        return work.getValue();
    }

    @Test
    void aReadyChallengeFromTheAiServiceIsStoredWithItsHiddenTests() {
        service.request(1, "sql", "python");
        when(ai.challenge(any())).thenReturn(new AiDtos.ChallengeResponse("READY", "Top customers", "Write it.",
                "reports.py", "starter", "test_reports.py", "tests", "solution", null, List.of()));

        submittedWork(Job.Type.CHALLENGE_GENERATE).get();

        Challenge c = stored.get(0);
        assertThat(c.getStatus()).isEqualTo(Challenge.Status.READY);
        assertThat(c.testName()).isEqualTo("test_reports.py");
        assertThat(c.testContent()).isEqualTo("tests");
        verify(llm).log(List.of(), "p-1");
    }

    @Test
    void aRejectedOrUnreachableGenerationIsNeverShown() {
        service.request(1, "sql", "python");
        when(ai.challenge(any())).thenThrow(new ApiException(HttpStatus.BAD_GATEWAY, "ai-service-unavailable", "x", "y"));

        submittedWork(Job.Type.CHALLENGE_GENERATE).get();

        assertThat(stored.get(0).getStatus()).isEqualTo(Challenge.Status.REJECTED);
        assertThat(service.list("sql", "python").challenges()).isEmpty();
    }

    @Test
    void aSecondRequestWhileOneIsBeingWrittenReturnsTheSameChallenge() {
        TaskBridgeService.RequestResult first = service.request(1, "sql", "python");
        TaskBridgeService.RequestResult second = service.request(1, "sql", "python");

        assertThat(second.challengeId()).isEqualTo(first.challengeId());
        assertThat(second.jobId()).isNull();
        assertThat(service.list("sql", "python").generating()).isTrue();
    }

    @Test
    void aGenerationThatNeverFinishedIsExpired() {
        service.request(1, "sql", "python");
        ReflectionTestUtils.setField(stored.get(0), "createdAt", NOW.minus(TaskBridgeService.GENERATION_TIMEOUT).minusSeconds(1));

        TaskBridgeService.SkillChallenges list = service.list("sql", "python");

        assertThat(list.generating()).isFalse();
        assertThat(stored.get(0).getStatus()).isEqualTo(Challenge.Status.REJECTED);
    }

    @Test
    void noMoreThanThreeReadyChallengesPerSkill() {
        readyChallenge(1);
        readyChallenge(2);
        readyChallenge(3);

        assertThat(service.list("sql", "python").canRequestMore()).isFalse();
        assertProblem(() -> service.request(1, "sql", "python"), "enough-challenges");
    }

    @Test
    void aSkillCannotBePractisedInAnotherLanguage() {
        assertProblem(() -> service.list("sql", "java"), "no-challenges");
        when(skills.findByCode("react")).thenReturn(Optional.of(entity(Skill.class, 9, "code", "react", "name", "React")));
        assertProblem(() -> service.request(1, "react", "node"), "no-challenges");
    }

    @Test
    void theStudentViewNeverContainsTheTestsOrTheReference() {
        readyChallenge(1);

        TaskBridgeService.ChallengeView view = service.view(1, 1);

        assertThat(view.starter()).contains("return []");
        assertThat(view.toString()).doesNotContain("from reports import").doesNotContain("REFERENCE_ONLY");
    }

    @Test
    void anAttemptRunsTheHiddenTestsAndRecordsTheResult() {
        readyChallenge(1);
        service.attempt(1, 1, "def top_customers(conn, n): return []\n");
        ChallengeAttempt saved = entity(ChallengeAttempt.class, 70, "challengeId", 1L, "userId", 1L,
                "content", "code", "status", ChallengeAttempt.Status.RUNNING);
        when(attempts.findById(70L)).thenReturn(Optional.of(saved));
        when(ai.challengeRun(any())).thenReturn(new AiDtos.AttemptResponse("failed", false,
                "Some hidden tests did not pass.", "1 failed"));

        submittedWork(Job.Type.CHALLENGE_RUN).get();

        ArgumentCaptor<AiDtos.AttemptRequest> request = ArgumentCaptor.forClass(AiDtos.AttemptRequest.class);
        verify(ai).challengeRun(request.capture());
        assertThat(request.getValue().testName()).isEqualTo("test_reports.py");
        assertThat(saved.getPassed()).isFalse();
        assertThat(saved.getOutput()).startsWith("Some hidden tests did not pass.");
    }

    @Test
    void aSandboxOutageIsAnErrorNotAFailedAttempt() {
        readyChallenge(1);
        service.attempt(1, 1, "x");
        ChallengeAttempt saved = entity(ChallengeAttempt.class, 70, "challengeId", 1L, "userId", 1L, "content", "x",
                "status", ChallengeAttempt.Status.RUNNING);
        when(attempts.findById(70L)).thenReturn(Optional.of(saved));
        when(ai.challengeRun(any())).thenThrow(new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "sandbox-unavailable",
                "x", "y"));

        submittedWork(Job.Type.CHALLENGE_RUN).get();

        assertThat(saved.getRunStatus()).isEqualTo("error");
    }

    @Test
    void oneRunAtATimePerStudentAndChallenge() {
        readyChallenge(1);
        when(attempts.existsByChallengeIdAndUserIdAndStatus(1L, 1L, ChallengeAttempt.Status.RUNNING)).thenReturn(true);

        assertProblem(() -> service.attempt(1, 1, "x"), "attempt-running");
        verify(jobs, never()).submit(anyLong(), eq(Job.Type.CHALLENGE_RUN), anyMap(), any());
    }

    @Test
    void onlyReadyChallengesCanBeOpened() {
        service.request(1, "sql", "python");
        long generating = stored.get(0).getId();

        assertProblem(() -> service.view(1, generating), "challenge-not-found");
    }
}
