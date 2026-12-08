package edu.sit.skillproof.job;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import edu.sit.skillproof.common.ApiExceptionHandler.ApiException;
import java.time.Clock;
import java.time.Instant;
import java.util.Map;
import java.util.function.Supplier;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.core.task.TaskExecutor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Creates jobs and runs their work in the background (D12).
 *
 * <p>Work starts only after the creating transaction commits, so the job row and anything
 * the work reads are already visible. Each status change commits on its own, so the
 * student can poll progress. Errors the student can act on ({@link ApiException}) are shown
 * as they are; anything else is logged and shown as a generic message.
 */
@Service
public class JobService {

    private static final Logger log = LoggerFactory.getLogger(JobService.class);

    private final JobRepository jobs;
    private final TaskExecutor executor;
    private final TransactionTemplate transactions;
    private final ObjectMapper json;
    private final Clock clock;

    public JobService(JobRepository jobs, @Qualifier("jobExecutor") TaskExecutor executor,
                      TransactionTemplate transactions, ObjectMapper json, Clock clock) {
        this.jobs = jobs;
        this.executor = executor;
        this.transactions = transactions;
        this.json = json;
        this.clock = clock;
    }

    public record JobView(Long id, Job.Type type, Job.Status status, Map<String, Object> payload,
                          Map<String, Object> result, String error, Instant createdAt, Instant finishedAt) {
    }

    /** Saves a QUEUED job and schedules {@code work} to run after the current transaction commits. */
    public Job submit(long userId, Job.Type type, Map<String, Object> payload, Supplier<Map<String, Object>> work) {
        Job job = jobs.save(new Job(userId, type, toJson(payload)));
        long jobId = job.getId();
        Runnable run = () -> executor.execute(() -> runNow(jobId, work));
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    run.run();
                }
            });
        } else {
            run.run();
        }
        return job;
    }

    /** Runs one job's work and records the outcome. Public so tests can run it synchronously. */
    public void runNow(long jobId, Supplier<Map<String, Object>> work) {
        update(jobId, Job::start);
        try {
            Map<String, Object> result = work.get();
            update(jobId, job -> job.finish(toJson(result), Instant.now(clock)));
        } catch (ApiException e) {
            update(jobId, job -> job.fail(e.getMessage(), Instant.now(clock)));
        } catch (RuntimeException e) {
            log.error("Job {} failed", jobId, e);
            update(jobId, job -> job.fail("Something went wrong while running this job. Try again later.",
                    Instant.now(clock)));
        }
    }

    public JobView get(long userId, long jobId) {
        Job job = jobs.findById(jobId)
                .filter(j -> j.getUserId() == userId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "job-not-found", "Job not found",
                        "No job " + jobId + " for this account."));
        return new JobView(job.getId(), job.getType(), job.getStatus(), fromJson(job.getPayload()),
                fromJson(job.getResult()), job.getError(), job.getCreatedAt(), job.getFinishedAt());
    }

    private void update(long jobId, java.util.function.Consumer<Job> change) {
        transactions.executeWithoutResult(status -> jobs.findById(jobId).ifPresent(change));
    }

    private String toJson(Map<String, Object> value) {
        if (value == null) {
            return null;
        }
        try {
            return json.writeValueAsString(value);
        } catch (JsonProcessingException e) {
            throw new IllegalArgumentException("Job data is not serialisable", e);
        }
    }

    @SuppressWarnings("unchecked")
    private Map<String, Object> fromJson(String value) {
        if (value == null) {
            return null;
        }
        try {
            return json.readValue(value, Map.class);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("Stored job data is not valid JSON", e);
        }
    }
}
