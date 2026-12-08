package edu.sit.skillproof.repo;

import edu.sit.skillproof.ai.AiDtos.IngestRequest;
import edu.sit.skillproof.ai.AiDtos.IngestResponse;
import edu.sit.skillproof.ai.AiServiceClient;
import edu.sit.skillproof.audit.AuditService;
import edu.sit.skillproof.common.ApiExceptionHandler.ApiException;
import edu.sit.skillproof.config.IntakeProperties;
import edu.sit.skillproof.consent.ConsentService;
import edu.sit.skillproof.github.GitHubApi.GitHubRepo;
import edu.sit.skillproof.github.GitHubService;
import edu.sit.skillproof.job.Job;
import edu.sit.skillproof.job.JobService;
import java.time.Clock;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Selected repositories (FR-EV-1, FR-EV-2) and their ingest with per-file authorship (FR-EV-4).
 * Only repositories the student granted the GitHub App access to can be selected.
 */
@Service
public class RepoService {

    private static final Logger log = LoggerFactory.getLogger(RepoService.class);

    private final SourceRepoRepository repos;
    private final RepoFileRepository files;
    private final GitHubService github;
    private final AiServiceClient ai;
    private final JobService jobs;
    private final ConsentService consents;
    private final AuditService audit;
    private final TransactionTemplate transactions;
    private final IntakeProperties.Limits limits;
    private final IntakeProperties.GitHub githubSettings;
    private final Clock clock;

    public RepoService(SourceRepoRepository repos, RepoFileRepository files, GitHubService github, AiServiceClient ai,
                       JobService jobs, ConsentService consents, AuditService audit, TransactionTemplate transactions,
                       IntakeProperties properties, Clock clock) {
        this.repos = repos;
        this.files = files;
        this.github = github;
        this.ai = ai;
        this.jobs = jobs;
        this.consents = consents;
        this.audit = audit;
        this.transactions = transactions;
        this.limits = properties.limits();
        this.githubSettings = properties.github();
        this.clock = clock;
    }

    public record AvailableRepo(String fullName, String defaultBranch, int sizeKb, boolean isPrivate,
                                boolean tooLarge, boolean selected) {
    }

    public record SelectedRepo(Long id, String fullName, String defaultBranch, SourceRepo.Status status,
                               String headSha, Integer sizeKb, Instant ingestedAt, String lastError,
                               int filesAnalysed, String webUrl) {
    }

    public record SelectResult(SelectedRepo repo, long jobId) {
    }

    public List<SelectedRepo> selected(long userId) {
        consents.requireActiveConsent(userId);
        return repos.findByUserIdOrderByGithubFullNameAsc(userId).stream().map(this::view).toList();
    }

    /** Repositories the GitHub App can see for this student, marked if already selected or too large. */
    public List<AvailableRepo> available(long userId) {
        Set<String> chosen = repos.findByUserIdOrderByGithubFullNameAsc(userId).stream()
                .map(SourceRepo::getGithubFullName).collect(Collectors.toSet());
        return github.accessibleRepos(userId).stream()
                .map(r -> new AvailableRepo(r.fullName(), r.defaultBranch(), r.sizeKb(), r.isPrivate(),
                        tooLarge(r.sizeKb()), chosen.contains(r.fullName())))
                .sorted(java.util.Comparator.comparing(AvailableRepo::fullName, String.CASE_INSENSITIVE_ORDER))
                .toList();
    }

    /** Selects (or re-ingests) a repository and starts an INGEST job. */
    public SelectResult select(long userId, String actorPseudoId, String fullName) {
        consents.requireActiveConsent(userId);
        GitHubRepo match = github.accessibleRepos(userId).stream()
                .filter(r -> r.fullName().equalsIgnoreCase(fullName))
                .findFirst()
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "repo-not-accessible",
                        "Repository not available", "SkillProof has no access to " + fullName
                        + ". Grant the GitHub App access to it first."));
        if (tooLarge(match.sizeKb())) {
            throw new ApiException(HttpStatus.PAYLOAD_TOO_LARGE, "repo-too-large", "Repository too large",
                    match.fullName() + " is about " + (match.sizeKb() / 1024) + " MB; the limit is "
                            + limits.maxRepoMb() + " MB.");
        }
        return transactions.execute(status -> {
            SourceRepo repo = repos.findByUserIdAndGithubFullName(userId, match.fullName()).orElse(null);
            if (repo == null) {
                if (repos.countByUserId(userId) >= limits.maxSelectedRepos()) {
                    throw new ApiException(HttpStatus.CONFLICT, "too-many-repos", "Too many repositories",
                            "You can select up to " + limits.maxSelectedRepos() + " repositories.");
                }
                repo = new SourceRepo(userId, match.fullName(), match.defaultBranch(), match.sizeKb());
            }
            repo.startIngest(match.defaultBranch(), match.sizeKb());
            repo = repos.save(repo);
            audit.record(actorPseudoId, "repository", repo.getId(), "SELECT", null, Map.of("ingest", true));
            long repoId = repo.getId();
            Job job = jobs.submit(userId, Job.Type.INGEST, Map.of("repoId", repoId), () -> ingest(userId, repoId));
            return new SelectResult(view(repo), job.getId());
        });
    }

    /** The INGEST job's work: clone through the AI service, then store authorship. */
    Map<String, Object> ingest(long userId, long repoId) {
        SourceRepo repo = repos.findById(repoId).orElseThrow();
        try {
            String token = github.accessToken(userId);
            IngestResponse result = ai.ingest(new IngestRequest(repo.workspaceKey(),
                    "https://github.com/" + repo.getGithubFullName() + ".git", repo.getDefaultBranch(), token,
                    github.authorEmails(userId, token)));
            transactions.executeWithoutResult(status -> {
                SourceRepo current = repos.findById(repoId).orElseThrow();
                files.deleteByRepoId(repoId);
                files.saveAll(result.files().stream()
                        .map(f -> new RepoFile(repoId, f.path(), f.totalLines(), Math.min(f.studentLines(), f.totalLines())))
                        .toList());
                current.ingested(result.headSha(), Instant.now(clock));
                repos.save(current);
            });
            return Map.of("repoId", repoId, "headSha", result.headSha(), "files", result.files().size(),
                    "studentCommits", result.studentCommits());
        } catch (RuntimeException e) {
            String message = e instanceof ApiException ? e.getMessage() : "Ingest failed. Try again later.";
            transactions.executeWithoutResult(status -> repos.findById(repoId).ifPresent(r -> {
                r.failed(message);
                repos.save(r);
            }));
            throw e;
        }
    }

    /** Removes a repository, its authorship and evidence (cascade) and its clone in the AI service. */
    public void remove(long userId, String actorPseudoId, long repoId) {
        SourceRepo repo = repos.findByIdAndUserId(repoId, userId).orElseThrow(() ->
                new ApiException(HttpStatus.NOT_FOUND, "repo-not-found", "Repository not found",
                        "No selected repository " + repoId + "."));
        String key = repo.workspaceKey();
        transactions.executeWithoutResult(status -> {
            repos.delete(repo);
            audit.record(actorPseudoId, "repository", repoId, "REMOVE", Map.of("selected", true),
                    Map.of("selected", false));
        });
        try {
            ai.deleteWorkspace(key);
        } catch (ApiException e) {
            log.warn("Could not delete AI workspace {}: {}", key, e.getMessage());
        }
    }

    private boolean tooLarge(int sizeKb) {
        return sizeKb > limits.maxRepoMb() * 1024;
    }

    private SelectedRepo view(SourceRepo repo) {
        int analysed = repo.getId() == null ? 0 : files.findByRepoId(repo.getId()).size();
        return new SelectedRepo(repo.getId(), repo.getGithubFullName(), repo.getDefaultBranch(), repo.getStatus(),
                repo.getHeadSha(), repo.getSizeKb(), repo.getIngestedAt(), repo.getLastError(), analysed,
                githubSettings.webUrl() + "/" + repo.getGithubFullName());
    }
}
