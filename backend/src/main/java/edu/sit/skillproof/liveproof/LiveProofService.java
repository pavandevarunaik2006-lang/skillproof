package edu.sit.skillproof.liveproof;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import edu.sit.skillproof.audit.AuditService;
import edu.sit.skillproof.claim.Claim;
import edu.sit.skillproof.claim.ClaimRepository;
import edu.sit.skillproof.claim.EvidenceItem;
import edu.sit.skillproof.claim.EvidenceItemRepository;
import edu.sit.skillproof.common.ApiExceptionHandler.ApiException;
import edu.sit.skillproof.review.Review;
import edu.sit.skillproof.review.ReviewRepository;
import edu.sit.skillproof.scoring.ScoringResult;
import edu.sit.skillproof.scoring.Verdict;
import edu.sit.skillproof.scoring.VerdictRepository;
import edu.sit.skillproof.scoring.VerdictService;
import edu.sit.skillproof.skill.SkillRepository;
import edu.sit.skillproof.user.User;
import edu.sit.skillproof.user.UserRepository;
import edu.sit.skillproof.viva.VivaService;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.security.SecureRandom;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Base64;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import org.springframework.context.event.EventListener;
import org.springframework.http.HttpStatus;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * LiveProof (FR-LP-1, FR-LP-2, D51). A student publishes a badge for a Supported verdict; anyone
 * with the link sees a summary without code; a verifier can ask for a re-check, which happens only
 * if the student accepts. The re-check is a short new viva scored by the same rules as a verdict
 * (EvidenceScorer) and never changes the claim's own verdict.
 */
@Service
public class LiveProofService {

    /** A pending request the student has not answered within this time expires (badge unchanged). */
    static final Duration PENDING_TTL = Duration.ofDays(14);
    /** D51: the requester's email is removed this long after the request closes. */
    static final Duration EMAIL_RETENTION = Duration.ofDays(30);
    /** At most this many re-check requests per badge per day, whoever asks. */
    static final int REQUESTS_PER_BADGE_PER_DAY = 3;

    private static final SecureRandom RANDOM = new SecureRandom();

    private final BadgeRepository badges;
    private final RecheckRequestRepository requests;
    private final ClaimRepository claims;
    private final VerdictRepository verdicts;
    private final ReviewRepository reviews;
    private final EvidenceItemRepository evidence;
    private final SkillRepository skills;
    private final UserRepository users;
    private final VivaService vivas;
    private final VerdictService verdictService;
    private final AuditService audit;
    private final RecheckRateLimiter limiter;
    private final ObjectMapper json;
    private final TransactionTemplate transactions;
    private final Clock clock;

    public LiveProofService(BadgeRepository badges, RecheckRequestRepository requests, ClaimRepository claims,
                            VerdictRepository verdicts, ReviewRepository reviews, EvidenceItemRepository evidence,
                            SkillRepository skills, UserRepository users, VivaService vivas,
                            VerdictService verdictService, AuditService audit,
                            RecheckRateLimiter limiter, ObjectMapper json, TransactionTemplate transactions,
                            Clock clock) {
        this.badges = badges;
        this.requests = requests;
        this.claims = claims;
        this.verdicts = verdicts;
        this.reviews = reviews;
        this.evidence = evidence;
        this.skills = skills;
        this.users = users;
        this.vivas = vivas;
        this.verdictService = verdictService;
        this.audit = audit;
        this.limiter = limiter;
        this.json = json;
        this.transactions = transactions;
        this.clock = clock;
    }

    // ------------------------------------------------------------------ views

    /** No code, no file paths, no email: only what a verifier needs (FR-LP-1, NFR-2). */
    public record EvidenceSummary(int ladderLevel, BigDecimal estimate, BigDecimal ciLow, BigDecimal ciHigh,
                                  int codeItems, int maxCodeLevel, int documents, int vivaAnswersCounted,
                                  BigDecimal vivaMeanScore, Boolean modifyTaskPassed) {
    }

    public record RecheckLine(Instant requestedAt, RecheckRequest.Status status, RecheckRequest.Result result,
                              Instant closedAt) {
    }

    public record PublicBadge(String slug, String skillName, String holderName, Claim.Level claimedLevel,
                              String verdict, Badge.Status status, Instant issuedAt, Instant lastVerifiedAt,
                              boolean stillCurrent, String rulesVersion, EvidenceSummary evidence,
                              List<RecheckLine> rechecks) {
    }

    /** The student sees who asked (until the email is removed) and can accept or decline. */
    public record RequestView(long id, String requesterEmail, RecheckRequest.Status status,
                              RecheckRequest.Result result, Long sessionId, Instant requestedAt, Instant closedAt) {
    }

    public record MyBadge(long id, String slug, long claimId, String skillName, String holderName,
                          Badge.Status status, Instant issuedAt, Instant lastVerifiedAt, boolean stillCurrent,
                          List<RequestView> requests) {
    }

    public record AcceptResult(long requestId, long sessionId, Long jobId) {
    }

    // ------------------------------------------------------------------ badges (FR-LP-1)

    /** Only for the claim's latest verdict, and only when the card shows Supported (after any review). */
    public MyBadge create(long studentId, long claimId, String holderName) {
        MyBadge created = transactions.execute(status -> {
            Claim claim = claims.findByIdAndUserId(claimId, studentId).orElseThrow(() -> new ApiException(
                    HttpStatus.NOT_FOUND, "claim-not-found", "Claim not found", "No claim " + claimId + "."));
            Verdict latest = verdicts.findFirstByClaimIdOrderByComputedAtDescIdDesc(claimId)
                    .orElseThrow(LiveProofService::notSupported);
            if (shownState(latest) != ScoringResult.State.SUPPORTED) {
                throw notSupported();
            }
            Optional<Badge> existing = badges.findByVerdictId(latest.getId());
            if (existing.isPresent()) {
                return myBadge(existing.get());
            }
            String name = holderName == null || holderName.isBlank() ? null : holderName.strip();
            Badge badge = badges.save(new Badge(latest.getId(), newSlug(), name, latest.getComputedAt()));
            audit.record(pseudoId(studentId), "badge", badge.getId(), "CREATE", null,
                    Map.of("verdictId", latest.getId()));
            return myBadge(badge);
        });
        return created;
    }

    public List<MyBadge> mine(long studentId) {
        return transactions.execute(status -> {
            List<Long> verdictIds = new ArrayList<>();
            for (Claim claim : claims.findByUserIdOrderByCreatedAtDesc(studentId)) {
                verdicts.findByClaimIdOrderByComputedAtDescIdDesc(claim.getId()).forEach(v -> verdictIds.add(v.getId()));
            }
            return verdictIds.isEmpty() ? List.<MyBadge>of()
                    : badges.findByVerdictIdInOrderByIdDesc(verdictIds).stream().map(this::myBadge).toList();
        });
    }

    /** Unpublishes the badge: the link stops working and its re-check history goes with it. */
    public void delete(long studentId, long badgeId) {
        transactions.executeWithoutResult(status -> {
            Badge badge = ownBadge(studentId, badgeId);
            badges.delete(badge);
            audit.record(pseudoId(studentId), "badge", badgeId, "DELETE", null, Map.of());
        });
    }

    public PublicBadge publicView(String slug) {
        return transactions.execute(status -> {
            Badge badge = badges.findByPublicSlug(slug).orElseThrow(LiveProofService::badgeNotFound);
            Verdict v = verdicts.findById(badge.getVerdictId()).orElseThrow(LiveProofService::badgeNotFound);
            Claim claim = claims.findById(v.getClaimId()).orElseThrow(LiveProofService::badgeNotFound);
            String skill = skills.findById(claim.getSkillId()).map(s -> s.getName()).orElse("");
            List<RecheckLine> history = requests.findByBadgeIdOrderByIdDesc(badge.getId()).stream()
                    .map(r -> new RecheckLine(r.getCreatedAt(), r.getStatus(), r.getResult(), r.getClosedAt())).toList();
            return new PublicBadge(badge.getPublicSlug(), skill, badge.getHolderName(), claim.getClaimedLevel(),
                    ScoringResult.State.SUPPORTED.name(), badge.getStatus(), badge.getCreatedAt(),
                    badge.getLastVerifiedAt(), isCurrent(v), v.getRulesVersion(), summary(v), history);
        });
    }

    // ------------------------------------------------------------------ re-checks (FR-LP-2)

    /** Public: a verifier asks for a re-check. Rate-limited per client and per badge (D51). */
    public void requestRecheck(String slug, String requesterEmail, String clientKey) {
        if (!limiter.tryAcquire(clientKey)) {
            throw new ApiException(HttpStatus.TOO_MANY_REQUESTS, "too-many-requests", "Too many requests",
                    "Please wait before asking for another re-check.");
        }
        transactions.executeWithoutResult(status -> {
            Badge badge = badges.findByPublicSlug(slug).orElseThrow(LiveProofService::badgeNotFound);
            if (requests.findByBadgeIdOrderByIdDesc(badge.getId()).stream().anyMatch(RecheckRequest::isOpen)) {
                throw new ApiException(HttpStatus.CONFLICT, "recheck-open", "Re-check already requested",
                        "This badge already has an open re-check request.");
            }
            Instant dayAgo = Instant.now(clock).minus(Duration.ofDays(1));
            if (requests.countByBadgeIdAndCreatedAtAfter(badge.getId(), dayAgo) >= REQUESTS_PER_BADGE_PER_DAY) {
                throw new ApiException(HttpStatus.TOO_MANY_REQUESTS, "too-many-requests", "Too many requests",
                        "This badge has had several re-check requests today. Try again tomorrow.");
            }
            RecheckRequest saved = requests.save(new RecheckRequest(badge.getId(), requesterEmail.strip()));
            audit.record(null, "recheck_request", saved.getId(), "REQUEST", null, Map.of("badgeId", badge.getId()));
        });
    }

    /** The student accepts: a new LiveProof viva starts (consent is checked by VivaService). */
    public AcceptResult accept(long studentId, long requestId) {
        long claimId = transactions.execute(status -> {
            RecheckRequest request = ownRequest(studentId, requestId);
            requirePending(request);
            return claimOfBadge(request.getBadgeId()).getId();
        });
        VivaService.StartResult started = vivas.startLiveProof(studentId, claimId);
        transactions.executeWithoutResult(status -> {
            RecheckRequest request = ownRequest(studentId, requestId);
            requirePending(request);
            request.accepted(started.sessionId());
            requests.save(request);
            audit.record(pseudoId(studentId), "recheck_request", requestId, "ACCEPT", null,
                    Map.of("sessionId", started.sessionId()));
        });
        return new AcceptResult(requestId, started.sessionId(), started.jobId());
    }

    /** The student declines: the badge shows Declined; nothing is shared with the requester. */
    public RequestView decline(long studentId, long requestId) {
        return transactions.execute(status -> {
            RecheckRequest request = ownRequest(studentId, requestId);
            requirePending(request);
            Instant now = Instant.now(clock);
            request.declined(RecheckRequest.Result.DECLINED, now);
            requests.save(request);
            Badge badge = badges.findById(request.getBadgeId()).orElseThrow();
            badge.recheckOutcome(Badge.Status.DECLINED, now);
            badges.save(badge);
            audit.record(pseudoId(studentId), "recheck_request", requestId, "DECLINE", null, Map.of());
            return requestView(request);
        });
    }

    /**
     * Settles an accepted re-check once its viva is finished and every grade and test run is in:
     * Supported under the verdict rules means re-verified; anything else means not re-verified.
     */
    @EventListener
    public void onLiveProofSessionChanged(VerdictService.LiveProofSessionChanged event) {
        settle(event.sessionId());
    }

    void settle(long sessionId) {
        Optional<ScoringResult> scored = verdictService.scoreSession(sessionId);
        if (scored.isEmpty()) {
            return;
        }
        transactions.executeWithoutResult(status -> requests.findByVivaSessionId(sessionId)
                .filter(r -> r.getStatus() == RecheckRequest.Status.ACCEPTED)
                .ifPresent(request -> {
                    boolean supported = scored.get().state() == ScoringResult.State.SUPPORTED;
                    Instant now = Instant.now(clock);
                    request.completed(supported ? RecheckRequest.Result.RE_VERIFIED
                            : RecheckRequest.Result.NOT_RE_VERIFIED, now);
                    requests.save(request);
                    Badge badge = badges.findById(request.getBadgeId()).orElseThrow();
                    badge.recheckOutcome(supported ? Badge.Status.RE_VERIFIED : Badge.Status.NOT_RE_VERIFIED, now);
                    badges.save(badge);
                    audit.record(null, "badge", badge.getId(), "RECHECK", null,
                            Map.of("requestId", request.getId(), "result", request.getResult().name(),
                                    "inputsHash", scored.get().inputsHash()));
                }));
    }

    /** Daily: expire unanswered requests and remove requester emails 30 days after closing (D51). */
    @Scheduled(cron = "${skillproof.liveproof.cleanup-cron:0 30 2 * * *}")
    public void cleanUp() {
        Instant now = Instant.now(clock);
        transactions.executeWithoutResult(status -> {
            for (RecheckRequest r : requests.findByStatusAndCreatedAtBefore(RecheckRequest.Status.PENDING,
                    now.minus(PENDING_TTL))) {
                r.declined(RecheckRequest.Result.EXPIRED, now);
                requests.save(r);
            }
            for (RecheckRequest r : requests.findByRequesterEmailIsNotNullAndClosedAtBefore(now.minus(EMAIL_RETENTION))) {
                r.forgetRequester();
                requests.save(r);
            }
        });
    }

    // ------------------------------------------------------------------ helpers

    private MyBadge myBadge(Badge badge) {
        Verdict v = verdicts.findById(badge.getVerdictId()).orElseThrow();
        Claim claim = claims.findById(v.getClaimId()).orElseThrow();
        String skill = skills.findById(claim.getSkillId()).map(s -> s.getName()).orElse("");
        List<RequestView> list = requests.findByBadgeIdOrderByIdDesc(badge.getId()).stream()
                .map(LiveProofService::requestView).toList();
        return new MyBadge(badge.getId(), badge.getPublicSlug(), claim.getId(), skill, badge.getHolderName(),
                badge.getStatus(), badge.getCreatedAt(), badge.getLastVerifiedAt(), isCurrent(v), list);
    }

    private static RequestView requestView(RecheckRequest r) {
        return new RequestView(r.getId(), r.getRequesterEmail(), r.getStatus(), r.getResult(), r.getVivaSessionId(),
                r.getCreatedAt(), r.getClosedAt());
    }

    EvidenceSummary summary(Verdict v) {
        List<ScoringResult.Observation> observations = read(v.getObservations());
        int maxCode = 0;
        int answers = 0;
        BigDecimal answerTotal = BigDecimal.ZERO;
        Boolean modifyPassed = null;
        for (ScoringResult.Observation o : observations) {
            switch (o.kind()) {
                case CODE -> maxCode = Math.max(maxCode, o.score().multiply(BigDecimal.valueOf(3))
                        .setScale(0, RoundingMode.HALF_UP).intValue());
                case VIVA_ANSWER -> {
                    answers++;
                    answerTotal = answerTotal.add(o.score().multiply(BigDecimal.valueOf(3)));
                }
                case MODIFY_TASK -> modifyPassed = o.score().signum() > 0;
                default -> {
                }
            }
        }
        List<EvidenceItem> items = evidence.findByClaimIdOrderByLevelDescFilePathAsc(v.getClaimId());
        int code = (int) items.stream().filter(i -> i.getType() == EvidenceItem.Type.CODE).count();
        int documents = items.size() - code;
        BigDecimal mean = answers == 0 ? null
                : answerTotal.divide(BigDecimal.valueOf(answers), 1, RoundingMode.HALF_UP);
        return new EvidenceSummary(v.getLadderLevel(), v.getPointEstimate(), v.getCiLow(), v.getCiHigh(), code, maxCode,
                documents, answers, mean, modifyPassed);
    }

    private List<ScoringResult.Observation> read(String text) {
        try {
            return text == null ? List.of() : json.readValue(text, new TypeReference<List<ScoringResult.Observation>>() { });
        } catch (JsonProcessingException e) {
            return List.of();
        }
    }

    /** True while the badge's verdict is still the claim's latest one. */
    private boolean isCurrent(Verdict v) {
        return verdicts.findFirstByClaimIdOrderByComputedAtDescIdDesc(v.getClaimId())
                .map(latest -> latest.getId().equals(v.getId())).orElse(false);
    }

    private ScoringResult.State shownState(Verdict v) {
        return reviews.findFirstByVerdictIdOrderByCreatedAtDescIdDesc(v.getId()).map(Review::getNewState)
                .orElse(v.getState());
    }

    private Claim claimOfBadge(long badgeId) {
        Badge badge = badges.findById(badgeId).orElseThrow(LiveProofService::badgeNotFound);
        Verdict v = verdicts.findById(badge.getVerdictId()).orElseThrow();
        return claims.findById(v.getClaimId()).orElseThrow();
    }

    private Badge ownBadge(long studentId, long badgeId) {
        Badge badge = badges.findById(badgeId).orElseThrow(LiveProofService::badgeNotFound);
        Verdict v = verdicts.findById(badge.getVerdictId()).orElseThrow(LiveProofService::badgeNotFound);
        claims.findByIdAndUserId(v.getClaimId(), studentId).orElseThrow(LiveProofService::badgeNotFound);
        return badge;
    }

    private RecheckRequest ownRequest(long studentId, long requestId) {
        RecheckRequest request = requests.findById(requestId).orElseThrow(LiveProofService::requestNotFound);
        try {
            ownBadge(studentId, request.getBadgeId());
        } catch (ApiException e) {
            throw requestNotFound();
        }
        return request;
    }

    private static void requirePending(RecheckRequest request) {
        if (request.getStatus() != RecheckRequest.Status.PENDING) {
            throw new ApiException(HttpStatus.CONFLICT, "recheck-not-pending", "Already answered",
                    "This re-check request has already been answered.");
        }
    }

    /** 128 random bits, URL-safe: the link is the only thing that reveals a badge. */
    static String newSlug() {
        byte[] bytes = new byte[16];
        RANDOM.nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

    private String pseudoId(long userId) {
        return users.findById(userId).map(User::getPseudoId).orElse(null);
    }

    private static ApiException notSupported() {
        return new ApiException(HttpStatus.CONFLICT, "not-supported", "Not Supported",
                "A badge can only be made for a skill whose latest EvidenceCard shows Supported.");
    }

    private static ApiException badgeNotFound() {
        return new ApiException(HttpStatus.NOT_FOUND, "badge-not-found", "Badge not found", "No such badge.");
    }

    private static ApiException requestNotFound() {
        return new ApiException(HttpStatus.NOT_FOUND, "recheck-not-found", "Request not found",
                "No such re-check request.");
    }
}
