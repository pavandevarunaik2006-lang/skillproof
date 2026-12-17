package edu.sit.skillproof.liveproof;

import static edu.sit.skillproof.TestEntities.assertProblem;
import static edu.sit.skillproof.TestEntities.entity;
import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.fasterxml.jackson.databind.ObjectMapper;
import edu.sit.skillproof.audit.AuditService;
import edu.sit.skillproof.claim.Claim;
import edu.sit.skillproof.claim.ClaimRepository;
import edu.sit.skillproof.claim.EvidenceItemRepository;
import edu.sit.skillproof.review.Review;
import edu.sit.skillproof.review.ReviewRepository;
import edu.sit.skillproof.scoring.ScoringResult;
import edu.sit.skillproof.scoring.Verdict;
import edu.sit.skillproof.scoring.VerdictRepository;
import edu.sit.skillproof.scoring.VerdictService;
import edu.sit.skillproof.skill.Skill;
import edu.sit.skillproof.skill.SkillRepository;
import edu.sit.skillproof.user.User;
import edu.sit.skillproof.user.UserRepository;
import edu.sit.skillproof.viva.VivaService;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

/** FR-LP-1, FR-LP-2, D51: badges only for Supported, re-checks only with the student's yes. */
class LiveProofServiceTest {

    static final Instant NOW = Instant.parse("2026-12-17T10:00:00Z");

    BadgeRepository badges = mock(BadgeRepository.class);
    RecheckRequestRepository requests = mock(RecheckRequestRepository.class);
    ClaimRepository claims = mock(ClaimRepository.class);
    VerdictRepository verdicts = mock(VerdictRepository.class);
    ReviewRepository reviews = mock(ReviewRepository.class);
    EvidenceItemRepository evidence = mock(EvidenceItemRepository.class);
    SkillRepository skills = mock(SkillRepository.class);
    UserRepository users = mock(UserRepository.class);
    VivaService vivas = mock(VivaService.class);
    VerdictService verdictService = mock(VerdictService.class);
    AuditService audit = mock(AuditService.class);
    RecheckRateLimiter limiter = mock(RecheckRateLimiter.class);

    LiveProofService service = new LiveProofService(badges, requests, claims, verdicts, reviews, evidence, skills,
            users, vivas, verdictService, audit, limiter, new ObjectMapper(),
            new TransactionTemplate(mock(PlatformTransactionManager.class)), Clock.fixed(NOW, ZoneOffset.UTC));

    Claim claim = entity(Claim.class, 3, "userId", 1L, "skillId", 5L, "claimedLevel", Claim.Level.INTERMEDIATE);
    Verdict verdict = entity(Verdict.class, 40, "claimId", 3L, "state", ScoringResult.State.SUPPORTED,
            "ladderLevel", 4, "pointEstimate", new BigDecimal("0.81"), "ciLow", new BigDecimal("0.70"),
            "ciHigh", new BigDecimal("0.90"), "rulesVersion", "r1", "computedAt", NOW,
            "observations", "[{\"kind\":\"CODE\",\"score\":0.6667,\"sourceId\":9},"
                    + "{\"kind\":\"VIVA_ANSWER\",\"score\":1,\"sourceId\":11},"
                    + "{\"kind\":\"VIVA_ANSWER\",\"score\":0.6667,\"sourceId\":12},"
                    + "{\"kind\":\"MODIFY_TASK\",\"score\":1,\"sourceId\":13}]");
    Badge badge = entity(Badge.class, 60, "verdictId", 40L, "publicSlug", "slug-abc", "status", Badge.Status.ACTIVE,
            "createdAt", NOW);
    List<RecheckRequest> stored = new ArrayList<>();

    @BeforeEach
    void setUp() {
        when(claims.findByIdAndUserId(3L, 1L)).thenReturn(Optional.of(claim));
        when(claims.findById(3L)).thenReturn(Optional.of(claim));
        when(verdicts.findById(40L)).thenReturn(Optional.of(verdict));
        when(verdicts.findFirstByClaimIdOrderByComputedAtDescIdDesc(3L)).thenReturn(Optional.of(verdict));
        when(skills.findById(5L)).thenReturn(Optional.of(entity(Skill.class, 5, "code", "java", "name", "Java")));
        when(users.findById(1L)).thenReturn(Optional.of(entity(User.class, 1, "pseudoId", "p-1")));
        when(badges.findByPublicSlug("slug-abc")).thenReturn(Optional.of(badge));
        when(badges.findById(60L)).thenReturn(Optional.of(badge));
        when(badges.save(any())).thenAnswer(i -> {
            Badge b = i.getArgument(0);
            if (b.getId() == null) {
                ReflectionTestUtils.setField(b, "id", 61L);
            }
            return b;
        });
        when(limiter.tryAcquire(anyString())).thenReturn(true);
        when(requests.findByBadgeIdOrderByIdDesc(60L)).thenAnswer(i -> List.copyOf(stored));
        when(requests.save(any())).thenAnswer(i -> {
            RecheckRequest r = i.getArgument(0);
            if (r.getId() == null) {
                ReflectionTestUtils.setField(r, "id", 80L + stored.size());
                ReflectionTestUtils.setField(r, "createdAt", NOW);
                stored.add(0, r);
            }
            return r;
        });
        when(requests.findById(anyLong())).thenAnswer(i -> stored.stream()
                .filter(r -> r.getId().equals(i.getArgument(0))).findFirst());
    }

    private RecheckRequest pendingRequest() {
        service.requestRecheck("slug-abc", " hr@example.com ", "10.0.0.1");
        return stored.get(0);
    }

    // ---------------------------------------------------------------- badges

    @ParameterizedTest(name = "{0} reviewed to {1}: badge allowed = {2}")
    @CsvSource({
            "SUPPORTED,    ,             true",
            "WEAK,         ,             false",
            "INSUFFICIENT, ,             false",
            "WEAK,         SUPPORTED,    true",
            "SUPPORTED,    INSUFFICIENT, false"})
    void aBadgeFollowsTheStateTheCardShows(ScoringResult.State system, ScoringResult.State reviewed, boolean allowed) {
        ReflectionTestUtils.setField(verdict, "state", system);
        if (reviewed != null) {
            when(reviews.findFirstByVerdictIdOrderByCreatedAtDescIdDesc(40L))
                    .thenReturn(Optional.of(entity(Review.class, 1, "verdictId", 40L, "newState", reviewed)));
        }
        if (allowed) {
            assertThat(service.create(1, 3, "  Asha  ").holderName()).isEqualTo("Asha");
        } else {
            assertProblem(() -> service.create(1, 3, null), "not-supported");
        }
    }

    @Test
    void aBadgeIsOnlyForTheLatestVerdict() {
        Verdict newer = entity(Verdict.class, 41, "claimId", 3L, "state", ScoringResult.State.WEAK, "computedAt", NOW);
        when(verdicts.findFirstByClaimIdOrderByComputedAtDescIdDesc(3L)).thenReturn(Optional.of(newer));

        assertProblem(() -> service.create(1, 3, null), "not-supported");
        assertThat(service.publicView("slug-abc").stillCurrent()).isFalse();
    }

    @Test
    void slugsAreLongAndUrlSafe() {
        String slug = LiveProofService.newSlug();
        assertThat(slug).hasSize(22).matches("[A-Za-z0-9_-]+");
        assertThat(LiveProofService.newSlug()).isNotEqualTo(slug);
    }

    @Test
    void thePublicPageSummarisesWithoutCode() {
        LiveProofService.PublicBadge page = service.publicView("slug-abc");

        assertThat(page.skillName()).isEqualTo("Java");
        assertThat(page.holderName()).isNull();
        assertThat(page.evidence().maxCodeLevel()).isEqualTo(2);
        assertThat(page.evidence().vivaAnswersCounted()).isEqualTo(2);
        assertThat(page.evidence().vivaMeanScore()).isEqualByComparingTo("2.5");
        assertThat(page.evidence().modifyTaskPassed()).isTrue();
        assertThat(page.toString()).doesNotContain("filePath").doesNotContain("@");
    }

    @Test
    void anUnknownSlugIsNotFound() {
        assertProblem(() -> service.publicView("nope"), "badge-not-found");
    }

    // ---------------------------------------------------------------- re-check requests

    @Test
    void aRequestIsStoredPendingUntilTheStudentAnswers() {
        RecheckRequest r = pendingRequest();

        assertThat(r.getStatus()).isEqualTo(RecheckRequest.Status.PENDING);
        assertThat(r.getRequesterEmail()).isEqualTo("hr@example.com");
        verify(vivas, never()).startLiveProof(anyLong(), anyLong());
        assertThat(service.publicView("slug-abc").toString()).doesNotContain("hr@example.com");
    }

    @Test
    void oneOpenRequestAtATime() {
        pendingRequest();
        assertProblem(() -> service.requestRecheck("slug-abc", "b@example.com", "10.0.0.2"), "recheck-open");
    }

    @Test
    void rateLimitedPerClientAndPerBadge() {
        when(limiter.tryAcquire("10.0.0.9")).thenReturn(false);
        assertProblem(() -> service.requestRecheck("slug-abc", "a@example.com", "10.0.0.9"), "too-many-requests");

        when(requests.countByBadgeIdAndCreatedAtAfter(any(Long.class), any())).thenReturn(3L);
        assertProblem(() -> service.requestRecheck("slug-abc", "a@example.com", "10.0.0.1"), "too-many-requests");
    }

    @Test
    void acceptingStartsALiveProofViva() {
        RecheckRequest r = pendingRequest();
        when(vivas.startLiveProof(1, 3)).thenReturn(new VivaService.StartResult(500, 901L));

        LiveProofService.AcceptResult result = service.accept(1, r.getId());

        assertThat(result.sessionId()).isEqualTo(500);
        assertThat(r.getStatus()).isEqualTo(RecheckRequest.Status.ACCEPTED);
        assertThat(r.getVivaSessionId()).isEqualTo(500L);
    }

    @Test
    void decliningMarksTheBadgeDeclined() {
        RecheckRequest r = pendingRequest();

        service.decline(1, r.getId());

        assertThat(r.getResult()).isEqualTo(RecheckRequest.Result.DECLINED);
        assertThat(badge.getStatus()).isEqualTo(Badge.Status.DECLINED);
        assertProblem(() -> service.accept(1, r.getId()), "recheck-not-pending");
    }

    @Test
    void anotherStudentCannotAnswerTheRequest() {
        RecheckRequest r = pendingRequest();
        when(claims.findByIdAndUserId(3L, 2L)).thenReturn(Optional.empty());

        assertProblem(() -> service.decline(2, r.getId()), "recheck-not-found");
    }

    // ---------------------------------------------------------------- outcome

    private ScoringResult scored(ScoringResult.State state) {
        return new ScoringResult(state, BigDecimal.ONE, BigDecimal.ONE, BigDecimal.ONE, BigDecimal.ONE, false,
                List.of(), List.of(), 4, "hash");
    }

    @ParameterizedTest(name = "{0} -> {1}")
    @CsvSource({"SUPPORTED, RE_VERIFIED", "WEAK, NOT_RE_VERIFIED", "INSUFFICIENT, NOT_RE_VERIFIED"})
    void theReCheckIsScoredByTheVerdictRules(ScoringResult.State state, Badge.Status expected) {
        RecheckRequest r = pendingRequest();
        r.accepted(500);
        when(requests.findByVivaSessionId(500L)).thenReturn(Optional.of(r));
        when(verdictService.scoreSession(500L)).thenReturn(Optional.of(scored(state)));
        Instant before = badge.getLastVerifiedAt();

        service.onLiveProofSessionChanged(new VerdictService.LiveProofSessionChanged(500));

        assertThat(badge.getStatus()).isEqualTo(expected);
        assertThat(r.getStatus()).isEqualTo(RecheckRequest.Status.COMPLETED);
        assertThat(badge.getLastVerifiedAt()).isEqualTo(expected == Badge.Status.RE_VERIFIED ? NOW : before);
    }

    @Test
    void nothingIsSettledWhileGradesArePending() {
        RecheckRequest r = pendingRequest();
        r.accepted(500);
        when(requests.findByVivaSessionId(500L)).thenReturn(Optional.of(r));
        when(verdictService.scoreSession(500L)).thenReturn(Optional.empty());

        service.onLiveProofSessionChanged(new VerdictService.LiveProofSessionChanged(500));

        assertThat(r.getStatus()).isEqualTo(RecheckRequest.Status.ACCEPTED);
        assertThat(badge.getStatus()).isEqualTo(Badge.Status.ACTIVE);
    }

    @Test
    void cleanUpExpiresOldRequestsAndForgetsEmails() {
        RecheckRequest old = new RecheckRequest(60, "old@example.com");
        RecheckRequest closed = new RecheckRequest(60, "closed@example.com");
        closed.completed(RecheckRequest.Result.RE_VERIFIED, NOW.minus(LiveProofService.EMAIL_RETENTION).minusSeconds(1));
        when(requests.findByStatusAndCreatedAtBefore(RecheckRequest.Status.PENDING,
                NOW.minus(LiveProofService.PENDING_TTL))).thenReturn(List.of(old));
        when(requests.findByRequesterEmailIsNotNullAndClosedAtBefore(NOW.minus(LiveProofService.EMAIL_RETENTION)))
                .thenReturn(List.of(closed));

        service.cleanUp();

        assertThat(old.getResult()).isEqualTo(RecheckRequest.Result.EXPIRED);
        assertThat(old.getRequesterEmail()).isEqualTo("old@example.com");
        assertThat(closed.getRequesterEmail()).isNull();
    }
}
