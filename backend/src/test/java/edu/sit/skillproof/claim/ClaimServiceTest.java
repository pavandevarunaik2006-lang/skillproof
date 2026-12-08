package edu.sit.skillproof.claim;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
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
import edu.sit.skillproof.common.ApiExceptionHandler.ApiException;
import edu.sit.skillproof.consent.ConsentService;
import edu.sit.skillproof.document.Document;
import edu.sit.skillproof.document.DocumentRepository;
import edu.sit.skillproof.intake.TestIntake;
import edu.sit.skillproof.job.JobService;
import edu.sit.skillproof.llm.LlmCall;
import edu.sit.skillproof.llm.LlmCallRepository;
import edu.sit.skillproof.repo.RepoFile;
import edu.sit.skillproof.repo.RepoFileRepository;
import edu.sit.skillproof.repo.SourceRepo;
import edu.sit.skillproof.repo.SourceRepoRepository;
import edu.sit.skillproof.skill.Skill;
import edu.sit.skillproof.skill.SkillRepository;
import edu.sit.skillproof.user.Role;
import edu.sit.skillproof.user.User;
import edu.sit.skillproof.user.UserRepository;
import java.lang.reflect.Constructor;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.http.HttpStatus;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

/** FR-CC-1..4 and FR-EV-3/4 rules applied when ClaimCheck results are stored. */
class ClaimServiceTest {

    static final Instant NOW = Instant.parse("2026-12-08T10:00:00Z");
    static final long USER = 7;

    ClaimRepository claims = mock(ClaimRepository.class);
    EvidenceItemRepository evidence = mock(EvidenceItemRepository.class);
    SkillRepository skills = mock(SkillRepository.class);
    SourceRepoRepository repos = mock(SourceRepoRepository.class);
    RepoFileRepository repoFiles = mock(RepoFileRepository.class);
    DocumentRepository documents = mock(DocumentRepository.class);
    LlmCallRepository llmCalls = mock(LlmCallRepository.class);
    UserRepository users = mock(UserRepository.class);
    AiServiceClient ai = mock(AiServiceClient.class);
    JobService jobs = mock(JobService.class);
    ConsentService consents = mock(ConsentService.class);
    AuditService audit = mock(AuditService.class);
    ClaimService service;

    Skill skill;
    Claim claim;
    SourceRepo repo;

    static <T> T entity(Class<T> type, long id) throws Exception {
        Constructor<T> constructor = type.getDeclaredConstructor();
        constructor.setAccessible(true);
        T value = constructor.newInstance();
        ReflectionTestUtils.setField(value, "id", id);
        return value;
    }

    VerdictService verdicts = mock(VerdictService.class);

    @BeforeEach
    void setUp() throws Exception {
        service = new ClaimService(claims, evidence, skills, repos, repoFiles, documents, llmCalls, users, ai, jobs,
                consents, audit, new TransactionTemplate(mock(PlatformTransactionManager.class)),
                verdicts, TestIntake.properties(), Clock.fixed(NOW, ZoneOffset.UTC));
        skill = entity(Skill.class, 1);
        ReflectionTestUtils.setField(skill, "code", "transactions");
        ReflectionTestUtils.setField(skill, "name", "Database transactions");
        ReflectionTestUtils.setField(skill, "category", "Databases");
        ReflectionTestUtils.setField(skill, "aliases", "acid|transaction management");
        claim = new Claim(USER, 1, Claim.Level.INTERMEDIATE, "transactions");
        ReflectionTestUtils.setField(claim, "id", 5L);
        repo = new SourceRepo(USER, "me/shop", "main", 100);
        ReflectionTestUtils.setField(repo, "id", 3L);
        ReflectionTestUtils.setField(repo, "headSha", "a".repeat(40));
        when(skills.findById(1L)).thenReturn(Optional.of(skill));
        when(skills.findByCode("transactions")).thenReturn(Optional.of(skill));
        when(skills.findAll()).thenReturn(List.of(skill));
        when(claims.findByIdAndUserId(5L, USER)).thenReturn(Optional.of(claim));
        when(claims.findById(5L)).thenReturn(Optional.of(claim));
        when(claims.save(any())).thenAnswer(i -> i.getArgument(0));
        User user = new User("s@x.edu", "h", Role.STUDENT, "S", null);
        when(users.findById(USER)).thenReturn(Optional.of(user));
    }

    @Test
    void skillAliasesAreSplit() {
        assertThat(skill.aliasList()).containsExactly("acid", "transaction management");
    }

    @Test
    void normalisationSendsTheSkillListAndKeepsKnownCodes() {
        when(ai.normalize(any())).thenReturn(new AiDtos.NormalizeResponse(List.of(
                new AiDtos.Candidate("transactions", "x", 1.0), new AiDtos.Candidate("removed-skill", "y", 0.4)), true));

        ClaimService.Normalisation result = service.normalise(USER, "ACID");

        assertThat(result.candidates()).containsExactly(
                new ClaimService.SkillCandidate("transactions", "Database transactions", "Databases", 1.0));
        ArgumentCaptor<AiDtos.NormalizeRequest> sent = ArgumentCaptor.forClass(AiDtos.NormalizeRequest.class);
        verify(ai).normalize(sent.capture());
        assertThat(sent.getValue().skills().get(0).aliases()).contains("acid");
    }

    @Test
    void claimsNeedConsent() {
        doThrow(new ApiException(HttpStatus.FORBIDDEN, "consent-required", "t", "d")).when(consents).requireActiveConsent(USER);

        assertThatThrownBy(() -> service.create(USER, "p", "transactions", Claim.Level.BEGINNER, "x")).hasMessage("d");
        assertThatThrownBy(() -> service.normalise(USER, "x")).hasMessage("d");
        assertThatThrownBy(() -> service.analyse(USER, 5)).hasMessage("d");
    }

    @Test
    void oneClaimPerSkill() {
        when(claims.existsByUserIdAndSkillId(USER, 1L)).thenReturn(true);

        assertThatThrownBy(() -> service.create(USER, "p", "transactions", Claim.Level.BEGINNER, "x"))
                .isInstanceOfSatisfying(ApiException.class, e -> assertThat(e.getProblemType()).isEqualTo("duplicate-claim"));
    }

    @Test
    void unknownSkillsAreRejected() {
        assertThatThrownBy(() -> service.create(USER, "p", "basket-weaving", Claim.Level.BEGINNER, "x"))
                .isInstanceOfSatisfying(ApiException.class, e -> assertThat(e.getProblemType()).isEqualTo("unknown-skill"));
    }

    @Test
    void claimCheckStoresEvidenceExplanationAndTheLlmCall() throws Exception {
        Document certificate = entity(Document.class, 9);
        ReflectionTestUtils.setField(certificate, "kind", Document.Kind.CERTIFICATE);
        ReflectionTestUtils.setField(certificate, "filename", "db.pdf");
        ReflectionTestUtils.setField(certificate, "text", "ACID transactions course");
        when(repos.findByUserIdAndStatus(USER, SourceRepo.Status.READY)).thenReturn(List.of(repo));
        when(documents.findByUserIdOrderByCreatedAtDesc(USER)).thenReturn(List.of(certificate));
        when(repoFiles.findByRepoId(3L)).thenReturn(List.of(new RepoFile(3, "src/OrderService.java", 10, 2)));
        when(ai.claimCheck(any())).thenReturn(new AiDtos.ClaimCheckResponse("transactions", List.of(
                new AiDtos.Match("repo-3", null, "CODE", "src/OrderService.java", 3, 3, "TX-ANNOTATION", 3),
                new AiDtos.Match("repo-99", null, "CODE", "evil.java", 1, 1, "TX-ANNOTATION", 3),
                new AiDtos.Match(null, 9L, "CERTIFICATE", "db.pdf", 1, 1, "DOC-CERTIFICATE-MENTION", 3))));
        when(ai.explain(any())).thenReturn(new AiDtos.ExplainResponse("Uses TX-ANNOTATION.", false, null,
                new AiDtos.LlmCall("explain", "fake", "f".repeat(64), 10, 5, 0, true)));

        Map<String, Object> result = service.runClaimCheck(USER, 5);

        @SuppressWarnings("unchecked")
        ArgumentCaptor<List<EvidenceItem>> saved = ArgumentCaptor.forClass(List.class);
        verify(evidence).deleteByClaimId(5);
        verify(evidence).saveAll(saved.capture());
        List<EvidenceItem> items = saved.getValue();
        assertThat(items).hasSize(2); // the match for someone else's repo key is dropped
        EvidenceItem code = items.get(0);
        assertThat(code.getRepoId()).isEqualTo(3L);
        assertThat(code.getAuthoredShare()).isEqualByComparingTo("0.2000");
        EvidenceItem doc = items.get(1);
        assertThat(doc.getLevel()).isEqualTo(1); // FR-EV-3: never above level 1
        assertThat(doc.getDocumentId()).isEqualTo(9L);
        assertThat(claim.getExplanation()).isEqualTo("Uses TX-ANNOTATION.");
        assertThat(claim.getAnalyzedAt()).isEqualTo(NOW);
        ArgumentCaptor<LlmCall> call = ArgumentCaptor.forClass(LlmCall.class);
        verify(llmCalls).save(call.capture());
        assertThat(call.getValue().getActorId()).hasSize(36); // pseudonymous ID, never a name or email
        assertThat(result).containsEntry("evidenceCount", 2).containsEntry("maxLevel", 3);
    }

    @Test
    void noEvidenceIsNeutralAndLogsNoLlmCall() {
        when(ai.claimCheck(any())).thenReturn(new AiDtos.ClaimCheckResponse("transactions", List.of()));
        when(ai.explain(any())).thenReturn(new AiDtos.ExplainResponse("No evidence found for this skill.", false, null, null));

        service.runClaimCheck(USER, 5);

        assertThat(claim.getExplanation()).startsWith("No evidence found").doesNotContainIgnoringCase("false claim");
        verify(llmCalls, never()).save(any());
    }

    @Test
    void evidenceLinksPointAtTheAnalysedCommitAndFlagLowAuthorship() {
        EvidenceItem mine = new EvidenceItem(5, 3L, null, EvidenceItem.Type.CODE, "src/A.java", 3, 9, "JAVA-CLASS", 2,
                new java.math.BigDecimal("0.9000"));
        EvidenceItem theirs = new EvidenceItem(5, 3L, null, EvidenceItem.Type.CODE, "web/b.js", 4, 4, "JS-FUNCTION", 2,
                new java.math.BigDecimal("0.2500"));
        when(evidence.findByClaimIdOrderByLevelDescFilePathAsc(5)).thenReturn(List.of(mine, theirs));
        when(repos.findById(3L)).thenReturn(Optional.of(repo));

        ClaimService.EvidenceList list = service.evidenceList(USER, false, 5);

        assertThat(list.items().get(0).url())
                .isEqualTo("https://github.test/me/shop/blob/" + "a".repeat(40) + "/src/A.java#L3-L9");
        assertThat(list.items().get(0).belowAuthorshipThreshold()).isFalse();
        assertThat(list.items().get(1).url()).endsWith("#L4");
        assertThat(list.items().get(1).belowAuthorshipThreshold()).isTrue();
        assertThat(list.claim().maxLevel()).isEqualTo(2);
    }

    @Test
    void studentsCannotReadOtherStudentsEvidenceButStaffCan() {
        when(claims.findByIdAndUserId(5L, 8L)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.evidenceList(8, false, 5))
                .isInstanceOfSatisfying(ApiException.class, e -> assertThat(e.getStatus()).isEqualTo(HttpStatus.NOT_FOUND));
        assertThat(service.evidenceList(8, true, 5).claim().id()).isEqualTo(5L);
    }

    @Test
    void analyseStartsAClaimCheckJob() {
        edu.sit.skillproof.job.Job job = new edu.sit.skillproof.job.Job(USER, edu.sit.skillproof.job.Job.Type.CLAIMCHECK, null);
        ReflectionTestUtils.setField(job, "id", 12L);
        when(jobs.submit(anyLong(), any(), any(), any())).thenReturn(job);

        assertThat(service.analyse(USER, 5)).isEqualTo(new ClaimService.AnalyzeResult(5, 12));
    }
}
