package edu.sit.skillproof.repo;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import edu.sit.skillproof.ai.AiDtos;
import edu.sit.skillproof.ai.AiServiceClient;
import edu.sit.skillproof.audit.AuditService;
import edu.sit.skillproof.common.ApiExceptionHandler.ApiException;
import edu.sit.skillproof.consent.ConsentService;
import edu.sit.skillproof.github.GitHubApi.GitHubRepo;
import edu.sit.skillproof.github.GitHubService;
import edu.sit.skillproof.intake.TestIntake;
import edu.sit.skillproof.job.Job;
import edu.sit.skillproof.job.JobService;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.http.HttpStatus;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

/** FR-EV-1, FR-EV-2, FR-EV-4. */
class RepoServiceTest {

    static final Instant NOW = Instant.parse("2026-12-08T10:00:00Z");
    static final long USER = 7;

    SourceRepoRepository repos = mock(SourceRepoRepository.class);
    RepoFileRepository files = mock(RepoFileRepository.class);
    GitHubService github = mock(GitHubService.class);
    AiServiceClient ai = mock(AiServiceClient.class);
    JobService jobs = mock(JobService.class);
    ConsentService consents = mock(ConsentService.class);
    AuditService audit = mock(AuditService.class);
    RepoService service;

    @BeforeEach
    void setUp() {
        service = new RepoService(repos, files, github, ai, jobs, consents, audit,
                new TransactionTemplate(mock(PlatformTransactionManager.class)), TestIntake.properties(),
                Clock.fixed(NOW, ZoneOffset.UTC));
        when(github.accessibleRepos(USER)).thenReturn(List.of(
                new GitHubRepo(1, "me/shop", "main", 2_000, false, ""),
                new GitHubRepo(2, "me/huge", "main", 60 * 1024, true, "")));
        when(repos.save(any())).thenAnswer(i -> {
            SourceRepo r = i.getArgument(0);
            if (r.getId() == null) {
                ReflectionTestUtils.setField(r, "id", 3L);
            }
            return r;
        });
        Job job = new Job(USER, Job.Type.INGEST, null);
        ReflectionTestUtils.setField(job, "id", 11L);
        when(jobs.submit(anyLong(), any(), any(), any())).thenReturn(job);
    }

    @Test
    void selectingARepoStartsAnIngestJob() {
        when(repos.findByUserIdAndGithubFullName(USER, "me/shop")).thenReturn(Optional.empty());

        RepoService.SelectResult result = service.select(USER, "p", "ME/SHOP");

        assertThat(result.jobId()).isEqualTo(11);
        assertThat(result.repo().status()).isEqualTo(SourceRepo.Status.INGESTING);
        assertThat(result.repo().fullName()).isEqualTo("me/shop");
        verify(jobs).submit(eq(USER), eq(Job.Type.INGEST), any(), any());
    }

    @Test
    void reposTheAppCannotSeeCannotBeSelected() {
        assertThatThrownBy(() -> service.select(USER, "p", "someone/else"))
                .isInstanceOfSatisfying(ApiException.class, e -> assertThat(e.getProblemType()).isEqualTo("repo-not-accessible"));
    }

    @Test
    void reposOverFiftyMegabytesAreRejectedWithAMessage() {
        assertThatThrownBy(() -> service.select(USER, "p", "me/huge"))
                .isInstanceOfSatisfying(ApiException.class, e -> {
                    assertThat(e.getStatus()).isEqualTo(HttpStatus.PAYLOAD_TOO_LARGE);
                    assertThat(e.getMessage()).contains("60 MB").contains("50 MB");
                });
        verify(jobs, never()).submit(anyLong(), any(), any(), any());
    }

    @Test
    void thereIsALimitOnSelectedRepos() {
        when(repos.findByUserIdAndGithubFullName(USER, "me/shop")).thenReturn(Optional.empty());
        when(repos.countByUserId(USER)).thenReturn(3L);

        assertThatThrownBy(() -> service.select(USER, "p", "me/shop"))
                .isInstanceOfSatisfying(ApiException.class, e -> assertThat(e.getProblemType()).isEqualTo("too-many-repos"));
    }

    @Test
    void availableReposAreMarkedSelectedOrTooLarge() {
        SourceRepo chosen = new SourceRepo(USER, "me/shop", "main", 2_000);
        when(repos.findByUserIdOrderByGithubFullNameAsc(USER)).thenReturn(List.of(chosen));

        assertThat(service.available(USER)).containsExactly(
                new RepoService.AvailableRepo("me/huge", "main", 60 * 1024, true, true, false),
                new RepoService.AvailableRepo("me/shop", "main", 2_000, false, false, true));
    }

    SourceRepo storedRepo() {
        SourceRepo repo = new SourceRepo(USER, "me/shop", "main", 2_000);
        ReflectionTestUtils.setField(repo, "id", 3L);
        when(repos.findById(3L)).thenReturn(Optional.of(repo));
        return repo;
    }

    @Test
    void aPublicRepoIsSelectedWithoutTheGitHubApp() {
        when(github.publicRepo("octo", "notes")).thenReturn(new GitHubRepo(9, "octo/notes", "main", 300, false, ""));
        when(repos.findByUserIdAndGithubFullName(USER, "octo/notes")).thenReturn(Optional.empty());

        RepoService.SelectResult result = service.selectPublic(USER, "p", "octo/notes", "octo");

        assertThat(result.repo().access()).isEqualTo(SourceRepo.Access.PUBLIC);
        assertThat(result.repo().status()).isEqualTo(SourceRepo.Status.INGESTING);
        verify(github, never()).accessibleRepos(anyLong());
    }

    @Test
    void aPublicRepoIsClonedWithoutATokenUsingTheLoginsCommitEmails() {
        SourceRepo repo = storedRepo();
        repo.usePublic("me");
        when(github.publicAuthorEmails("me", "shop", "me")).thenReturn(List.of("1+me@users.noreply.github.com"));
        when(ai.ingest(any())).thenReturn(new AiDtos.IngestResponse("repo-3", "a".repeat(40), 1000, 9, 7, 0, List.of()));

        service.ingest(USER, 3);

        ArgumentCaptor<AiDtos.IngestRequest> request = ArgumentCaptor.forClass(AiDtos.IngestRequest.class);
        verify(ai).ingest(request.capture());
        assertThat(request.getValue()).isEqualTo(new AiDtos.IngestRequest("repo-3",
                "https://github.com/me/shop.git", "main", null, List.of("1+me@users.noreply.github.com")));
        verify(github, never()).accessToken(anyLong());
        assertThat(repo.getStatus()).isEqualTo(SourceRepo.Status.READY);
    }

    @Test
    void ingestStoresAuthorshipAndMarksTheRepoReady() {
        SourceRepo repo = storedRepo();
        when(github.accessToken(USER)).thenReturn("ghu");
        when(github.authorEmails(USER, "ghu")).thenReturn(List.of("me@x.edu"));
        when(ai.ingest(any())).thenReturn(new AiDtos.IngestResponse("repo-3", "a".repeat(40), 1000, 9, 7, 0, List.of(
                new AiDtos.FileAuthorship("src/A.java", 10, 9), new AiDtos.FileAuthorship("web/b.js", 4, 1))));

        service.ingest(USER, 3);

        ArgumentCaptor<AiDtos.IngestRequest> request = ArgumentCaptor.forClass(AiDtos.IngestRequest.class);
        verify(ai).ingest(request.capture());
        assertThat(request.getValue()).isEqualTo(new AiDtos.IngestRequest("repo-3",
                "https://github.com/me/shop.git", "main", "ghu", List.of("me@x.edu")));
        verify(files).deleteByRepoId(3);
        assertThat(repo.getStatus()).isEqualTo(SourceRepo.Status.READY);
        assertThat(repo.getIngestedAt()).isEqualTo(NOW);
    }

    @Test
    void failedIngestKeepsTheReasonForTheStudent() {
        SourceRepo repo = storedRepo();
        when(github.accessToken(USER)).thenReturn("ghu");
        when(ai.ingest(any())).thenThrow(new ApiException(HttpStatus.PAYLOAD_TOO_LARGE, "repo-too-large", "t",
                "The repository is 70 MB; the limit is 50 MB."));

        assertThatThrownBy(() -> service.ingest(USER, 3)).isInstanceOf(ApiException.class);
        assertThat(repo.getStatus()).isEqualTo(SourceRepo.Status.FAILED);
        assertThat(repo.getLastError()).contains("70 MB");
    }

    @Test
    void removingARepoAlsoDeletesItsClone() {
        SourceRepo repo = storedRepo();
        when(repos.findByIdAndUserId(3L, USER)).thenReturn(Optional.of(repo));

        service.remove(USER, "p", 3);

        verify(repos).delete(repo);
        verify(ai).deleteWorkspace("repo-3");
    }

    @Test
    void cloneDeletionFailureDoesNotBlockRemoval() {
        SourceRepo repo = storedRepo();
        when(repos.findByIdAndUserId(3L, USER)).thenReturn(Optional.of(repo));
        org.mockito.Mockito.doThrow(new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "ai-service-unavailable", "t", "d"))
                .when(ai).deleteWorkspace(anyString());

        service.remove(USER, "p", 3);

        verify(repos).delete(repo);
    }

    @Test
    void authoredShareIsRoundedToFourPlaces() {
        assertThat(new RepoFile(3, "a", 3, 1).share()).isEqualByComparingTo("0.3333");
        assertThat(new RepoFile(3, "a", 0, 0).share()).isEqualByComparingTo("0");
    }
}
