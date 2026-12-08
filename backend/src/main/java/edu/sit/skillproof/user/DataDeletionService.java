package edu.sit.skillproof.user;

import edu.sit.skillproof.ai.AiServiceClient;
import edu.sit.skillproof.audit.AuditService;
import edu.sit.skillproof.claim.ClaimRepository;
import edu.sit.skillproof.common.ApiExceptionHandler.ApiException;
import edu.sit.skillproof.job.Job;
import edu.sit.skillproof.job.JobRepository;
import edu.sit.skillproof.repo.SourceRepo;
import edu.sit.skillproof.repo.SourceRepoRepository;
import edu.sit.skillproof.viva.ModifyTask;
import edu.sit.skillproof.viva.ModifyTaskRepository;
import edu.sit.skillproof.viva.VivaSession;
import edu.sit.skillproof.viva.VivaSessionRepository;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * FR-AC-3 / NFR-1: a student deletes all their data. Files go first (cloned repositories and modify-task
 * folders in the AI service), then the user row; every student table cascades from it (V1, V3, V5).
 * The audit log keeps one anonymised event with counts only (D45).
 */
@Service
public class DataDeletionService {

    public static final String CONFIRM_WORD = "DELETE";

    private static final Logger log = LoggerFactory.getLogger(DataDeletionService.class);

    private final UserRepository users;
    private final SourceRepoRepository repos;
    private final ClaimRepository claims;
    private final VivaSessionRepository sessions;
    private final ModifyTaskRepository tasks;
    private final JobRepository jobs;
    private final AiServiceClient ai;
    private final AuditService audit;
    private final TransactionTemplate transactions;

    public DataDeletionService(UserRepository users, SourceRepoRepository repos, ClaimRepository claims,
                               VivaSessionRepository sessions, ModifyTaskRepository tasks, JobRepository jobs,
                               AiServiceClient ai, AuditService audit, TransactionTemplate transactions) {
        this.users = users;
        this.repos = repos;
        this.claims = claims;
        this.sessions = sessions;
        this.tasks = tasks;
        this.jobs = jobs;
        this.ai = ai;
        this.audit = audit;
        this.transactions = transactions;
    }

    public record DeletionResult(int repositories, int claims, int vivas, int filesNotRemoved) {
    }

    public DeletionResult deleteAll(long userId, String confirm) {
        if (!CONFIRM_WORD.equals(confirm)) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "confirm-delete", "Confirmation needed",
                    "Type " + CONFIRM_WORD + " to confirm that all your data should be deleted.");
        }
        User user = users.findById(userId).orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND,
                "user-not-found", "Account not found", "This account no longer exists."));
        if (user.getRole() != Role.STUDENT) {
            throw new ApiException(HttpStatus.FORBIDDEN, "staff-deletion", "Not for staff accounts",
                    "Faculty and admin accounts are removed by an administrator, so reviews stay attributable.");
        }
        // A running ingest could write a new clone after its folder was removed: wait for it instead.
        if (jobs.existsByUserIdAndStatusIn(userId, List.of(Job.Status.QUEUED, Job.Status.RUNNING))) {
            throw new ApiException(HttpStatus.CONFLICT, "jobs-running", "Work in progress",
                    "An import, ClaimCheck or viva step is still running. Try again when it has finished.");
        }

        List<SourceRepo> repoList = repos.findByUserIdOrderByGithubFullNameAsc(userId);
        List<VivaSession> sessionList = sessions.findByUserId(userId);
        int claimCount = claims.findByUserIdOrderByCreatedAtDesc(userId).size();
        List<String> folders = new ArrayList<>(repoList.stream().map(SourceRepo::workspaceKey).toList());
        for (VivaSession s : sessionList) {
            tasks.findBySessionId(s.getId()).map(ModifyTask::taskKey).ifPresent(folders::add);
        }
        int failed = 0;
        for (String key : folders) {
            try {
                ai.deleteWorkspace(key);
            } catch (RuntimeException e) {
                failed++;
                log.warn("Could not remove workspace {}: {}", key, e.getMessage());
            }
        }
        int notRemoved = failed;
        transactions.executeWithoutResult(status -> {
            users.delete(users.findById(userId).orElseThrow());
            audit.record(null, "user", null, "DATA_DELETED", null, Map.of("repositories", repoList.size(),
                    "claims", claimCount, "vivas", sessionList.size(), "filesNotRemoved", notRemoved));
        });
        return new DeletionResult(repoList.size(), claimCount, sessionList.size(), notRemoved);
    }
}
