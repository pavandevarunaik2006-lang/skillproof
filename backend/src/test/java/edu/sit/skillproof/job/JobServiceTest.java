package edu.sit.skillproof.job;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.fasterxml.jackson.databind.ObjectMapper;
import edu.sit.skillproof.common.ApiExceptionHandler.ApiException;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.core.task.SyncTaskExecutor;
import org.springframework.http.HttpStatus;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

/** D12: background jobs record their outcome; only actionable messages reach the student. */
class JobServiceTest {

    static final Instant NOW = Instant.parse("2026-12-08T10:00:00Z");

    JobRepository repository = mock(JobRepository.class);
    Job job = new Job(7, Job.Type.INGEST, "{\"repoId\":1}");
    JobService service;
    List<Job.Status> seen = new ArrayList<>();

    @BeforeEach
    void setUp() {
        ReflectionTestUtils.setField(job, "id", 11L);
        when(repository.save(any())).thenReturn(job);
        when(repository.findById(11L)).thenAnswer(i -> {
            seen.add(job.getStatus());
            return Optional.of(job);
        });
        service = new JobService(repository, new SyncTaskExecutor(),
                new TransactionTemplate(mock(PlatformTransactionManager.class)), new ObjectMapper(),
                Clock.fixed(NOW, ZoneOffset.UTC));
    }

    @Test
    void successfulWorkIsDoneWithItsResult() {
        service.submit(7, Job.Type.INGEST, Map.of("repoId", 1), () -> Map.of("files", 12));

        assertThat(job.getStatus()).isEqualTo(Job.Status.DONE);
        assertThat(job.getResult()).isEqualTo("{\"files\":12}");
        assertThat(job.getFinishedAt()).isEqualTo(NOW);
        assertThat(seen).startsWith(Job.Status.QUEUED, Job.Status.RUNNING);
    }

    @Test
    void actionableErrorsAreShownAsTheyAre() {
        service.runNow(11, () -> {
            throw new ApiException(HttpStatus.PAYLOAD_TOO_LARGE, "repo-too-large", "t", "The repository is 80 MB.");
        });

        assertThat(job.getStatus()).isEqualTo(Job.Status.FAILED);
        assertThat(job.getError()).isEqualTo("The repository is 80 MB.");
    }

    @Test
    void unexpectedErrorsAreHiddenBehindAGenericMessage() {
        service.runNow(11, () -> {
            throw new IllegalStateException("NullPointer in internals at /srv/app");
        });

        assertThat(job.getError()).doesNotContain("internals").contains("Try again later");
    }

    @Test
    void studentsSeeOnlyTheirOwnJobs() {
        assertThat(service.get(7, 11).payload()).isEqualTo(Map.of("repoId", 1));
        assertThatThrownBy(() -> service.get(8, 11))
                .isInstanceOfSatisfying(ApiException.class, e -> assertThat(e.getStatus()).isEqualTo(HttpStatus.NOT_FOUND));
    }
}
