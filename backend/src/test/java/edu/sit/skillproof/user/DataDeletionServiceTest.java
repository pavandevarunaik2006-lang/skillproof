package edu.sit.skillproof.user;

import static edu.sit.skillproof.TestEntities.entity;
import static edu.sit.skillproof.TestEntities.assertProblem;
import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import edu.sit.skillproof.ai.AiServiceClient;
import edu.sit.skillproof.audit.AuditService;
import edu.sit.skillproof.claim.Claim;
import edu.sit.skillproof.claim.ClaimRepository;
import edu.sit.skillproof.job.JobRepository;
import edu.sit.skillproof.repo.SourceRepo;
import edu.sit.skillproof.repo.SourceRepoRepository;
import edu.sit.skillproof.viva.ModifyTask;
import edu.sit.skillproof.viva.ModifyTaskRepository;
import edu.sit.skillproof.viva.VivaSession;
import edu.sit.skillproof.viva.VivaSessionRepository;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.mockito.InOrder;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

/** FR-AC-3: delete everything; the audit log keeps one anonymised event. */
class DataDeletionServiceTest {

    UserRepository users = mock(UserRepository.class);
    SourceRepoRepository repos = mock(SourceRepoRepository.class);
    ClaimRepository claims = mock(ClaimRepository.class);
    VivaSessionRepository sessions = mock(VivaSessionRepository.class);
    ModifyTaskRepository tasks = mock(ModifyTaskRepository.class);
    JobRepository jobs = mock(JobRepository.class);
    AiServiceClient ai = mock(AiServiceClient.class);
    AuditService audit = mock(AuditService.class);

    DataDeletionService service = new DataDeletionService(users, repos, claims, sessions, tasks, jobs, ai, audit,
            new TransactionTemplate(mock(PlatformTransactionManager.class)));

    User student = entity(User.class, 1, "role", Role.STUDENT, "pseudoId", "3f2a9c1d-0000-4000-8000-000000000001");

    @BeforeEach
    void setUp() {
        when(users.findById(1L)).thenReturn(Optional.of(student));
        when(repos.findByUserIdOrderByGithubFullNameAsc(1L)).thenReturn(List.of(entity(SourceRepo.class, 11),
                entity(SourceRepo.class, 12)));
        when(claims.findByUserIdOrderByCreatedAtDesc(1L)).thenReturn(List.of(entity(Claim.class, 7)));
        when(sessions.findByUserId(1L)).thenReturn(List.of(entity(VivaSession.class, 30), entity(VivaSession.class, 31)));
        when(tasks.findBySessionId(30L)).thenReturn(Optional.of(entity(ModifyTask.class, 60)));
        when(tasks.findBySessionId(31L)).thenReturn(Optional.empty());
    }

    @Test
    void filesFirstThenTheUserThenOneAnonymousEvent() {
        DataDeletionService.DeletionResult result = service.deleteAll(1, "DELETE");

        assertThat(result).isEqualTo(new DataDeletionService.DeletionResult(2, 1, 2, 0));
        InOrder order = inOrder(ai, users, audit);
        order.verify(ai).deleteWorkspace("repo-11");
        order.verify(ai).deleteWorkspace("repo-12");
        order.verify(ai).deleteWorkspace("task-60");
        order.verify(users).delete(student);
        ArgumentCaptor<Object> event = ArgumentCaptor.forClass(Object.class);
        order.verify(audit).record(isNull(), eq("user"), isNull(), eq("DATA_DELETED"), isNull(), event.capture());
        assertThat(event.getValue()).isEqualTo(Map.of("repositories", 2, "claims", 1, "vivas", 2, "filesNotRemoved", 0));
        assertThat(event.getValue().toString()).doesNotContain("3f2a9c1d");
    }

    @Test
    void aFolderThatCannotBeRemovedIsCountedNotFatal() {
        doThrow(new IllegalStateException("AI service down")).when(ai).deleteWorkspace("repo-12");

        assertThat(service.deleteAll(1, "DELETE").filesNotRemoved()).isEqualTo(1);
        verify(users).delete(student);
    }

    @Test
    void needsTheConfirmationWordAStudentAndNoRunningJobs() {
        assertProblem(() -> service.deleteAll(1, "delete"), "confirm-delete");

        when(jobs.existsByUserIdAndStatusIn(eq(1L), any())).thenReturn(true);
        assertProblem(() -> service.deleteAll(1, "DELETE"), "jobs-running");

        when(users.findById(2L)).thenReturn(Optional.of(entity(User.class, 2, "role", Role.FACULTY)));
        assertProblem(() -> service.deleteAll(2, "DELETE"), "staff-deletion");

        verify(users, never()).delete(any());
        verify(ai, never()).deleteWorkspace(any());
    }
}
