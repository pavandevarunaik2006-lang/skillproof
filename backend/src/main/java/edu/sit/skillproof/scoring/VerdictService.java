package edu.sit.skillproof.scoring;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import edu.sit.skillproof.audit.AuditService;
import edu.sit.skillproof.claim.Claim;
import edu.sit.skillproof.claim.ClaimRepository;
import edu.sit.skillproof.claim.EvidenceItem;
import edu.sit.skillproof.claim.EvidenceItemRepository;
import edu.sit.skillproof.review.Appeal;
import edu.sit.skillproof.review.AppealRepository;
import edu.sit.skillproof.review.ReviewRepository;
import edu.sit.skillproof.viva.ModifyTask;
import edu.sit.skillproof.viva.ModifyTaskRepository;
import edu.sit.skillproof.viva.VivaAnswer;
import edu.sit.skillproof.viva.VivaAnswerRepository;
import edu.sit.skillproof.viva.VivaQuestion;
import edu.sit.skillproof.viva.VivaQuestionRepository;
import edu.sit.skillproof.viva.VivaSession;
import edu.sit.skillproof.viva.VivaSessionRepository;
import java.time.Clock;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Builds the scoring input from stored records and keeps each claim's verdict current (FR-EC-1).
 * Called after every event that can change an input: ClaimCheck, a grade, a modify run, the end of a
 * viva and a faculty score. A new verdict row is written only when the inputs hash changes (NFR-7).
 */
@Service
public class VerdictService {

    private final ClaimRepository claims;
    private final EvidenceItemRepository evidence;
    private final VivaSessionRepository sessions;
    private final VivaQuestionRepository questions;
    private final VivaAnswerRepository answers;
    private final ModifyTaskRepository tasks;
    private final VerdictRepository verdicts;
    private final ReviewRepository reviews;
    private final AppealRepository appeals;
    private final AuditService audit;
    private final ObjectMapper json;
    private final TransactionTemplate transactions;
    private final ScoringProperties rules;
    private final EvidenceScorer scorer;
    private final Clock clock;
    private final ApplicationEventPublisher events;

    public VerdictService(ClaimRepository claims, EvidenceItemRepository evidence, VivaSessionRepository sessions,
                          VivaQuestionRepository questions, VivaAnswerRepository answers, ModifyTaskRepository tasks,
                          VerdictRepository verdicts, ReviewRepository reviews, AppealRepository appeals,
                          AuditService audit, ObjectMapper json, TransactionTemplate transactions,
                          ScoringProperties rules, Clock clock, ApplicationEventPublisher events) {
        this.claims = claims;
        this.evidence = evidence;
        this.sessions = sessions;
        this.questions = questions;
        this.answers = answers;
        this.tasks = tasks;
        this.verdicts = verdicts;
        this.reviews = reviews;
        this.appeals = appeals;
        this.audit = audit;
        this.json = json;
        this.transactions = transactions;
        this.rules = rules;
        this.scorer = new EvidenceScorer(rules);
        this.clock = clock;
        this.events = events;
    }

    /** What went into a verdict, or why none can be computed yet. */
    record Inputs(ScoringInput input, Long sessionId) {
    }

    /**
     * Recomputes the claim's verdict. Returns the new verdict, or empty when nothing changed or the
     * inputs are not settled yet (a grade or a test run still in progress). Synchronized so two jobs
     * finishing together cannot write the same verdict twice.
     */
    public synchronized Optional<Verdict> recompute(long claimId) {
        return transactions.execute(status -> {
            Claim claim = claims.findById(claimId).orElse(null);
            if (claim == null || claim.getAnalyzedAt() == null) {
                return Optional.<Verdict>empty();
            }
            Optional<Inputs> inputs = inputs(claim);
            if (inputs.isEmpty()) {
                return Optional.<Verdict>empty();
            }
            ScoringResult result = scorer.score(inputs.get().input());
            Optional<Verdict> latest = verdicts.findFirstByClaimIdOrderByComputedAtDescIdDesc(claimId);
            if (latest.isPresent() && latest.get().getInputsHash().equals(result.inputsHash())) {
                refreshStatus(claim, latest.get());
                return Optional.<Verdict>empty();
            }
            Verdict saved = verdicts.save(new Verdict(claimId, inputs.get().sessionId(), result,
                    write(result.reasons()), write(result.observations()), rules.rulesVersion(), Instant.now(clock)));
            latest.ifPresent(old -> moveOpenAppeals(old, saved));
            audit.record(null, "verdict", saved.getId(), "COMPUTE",
                    latest.map(VerdictService::summary).orElse(null), summary(saved));
            refreshStatus(claim, saved);
            return Optional.of(saved);
        });
    }

    /** A LiveProof re-check session changed (an answer graded, a test run done, or it finished). */
    public record LiveProofSessionChanged(long sessionId) {
    }

    /**
     * Recompute for the claim a viva session belongs to. A LiveProof re-check never changes the
     * claim's verdict: it is scored on its own (FR-LP-2), so listeners are told instead.
     */
    public Optional<Verdict> recomputeForSession(long sessionId) {
        Optional<VivaSession> session = sessions.findById(sessionId);
        if (session.isPresent() && session.get().getMode() == VivaSession.Mode.LIVEPROOF) {
            events.publishEvent(new LiveProofSessionChanged(sessionId));
            return Optional.empty();
        }
        return session.flatMap(s -> recompute(s.getClaimId()));
    }

    /**
     * FR-LP-2: scores one finished LiveProof session with the same rules as a verdict, without
     * saving anything. Empty while a grade or a test run is pending, or if the session is not finished.
     */
    public Optional<ScoringResult> scoreSession(long sessionId) {
        return transactions.execute(status -> {
            VivaSession session = sessions.findById(sessionId).orElse(null);
            if (session == null || session.getStatus() != VivaSession.Status.FINISHED) {
                return Optional.<ScoringResult>empty();
            }
            Claim claim = claims.findById(session.getClaimId()).orElse(null);
            if (claim == null) {
                return Optional.<ScoringResult>empty();
            }
            return inputs(claim, Optional.of(session)).map(i -> scorer.score(i.input()));
        });
    }

    /**
     * ASSESSED, or UNDER_REVIEW while the latest verdict is flagged and not yet reviewed, or while the
     * student's request for review is open (FR-EC-3, FR-EC-4). Must run inside a transaction.
     */
    public void refreshStatus(Claim claim, Verdict latest) {
        boolean flaggedAndUnreviewed = latest.isNeedsReview() && !reviews.existsByVerdictId(latest.getId());
        boolean appealOpen = appeals.existsByVerdictIdAndStatus(latest.getId(), Appeal.Status.OPEN);
        claim.updateStatus(flaggedAndUnreviewed || appealOpen ? Claim.Status.UNDER_REVIEW : Claim.Status.ASSESSED);
        claims.save(claim);
    }

    /** Reads the inputs for a claim and its latest finished assessed viva. */
    Optional<Inputs> inputs(Claim claim) {
        return inputs(claim, sessions.findFirstByClaimIdAndModeAndStatusOrderByFinishedAtDescIdDesc(
                claim.getId(), VivaSession.Mode.ASSESSED, VivaSession.Status.FINISHED));
    }

    /** Reads the inputs for a claim and one viva session. Empty while a grade is pending or the modify task is being tested. */
    Optional<Inputs> inputs(Claim claim, Optional<VivaSession> session) {
        List<EvidenceItem> items = evidence.findByClaimIdOrderByLevelDescFilePathAsc(claim.getId());
        EvidenceItem bestCode = items.stream().filter(i -> i.getType() == EvidenceItem.Type.CODE)
                .max((a, b) -> Integer.compare(a.getLevel(), b.getLevel())).orElse(null);
        int maxAny = items.stream().mapToInt(EvidenceItem::getLevel).max().orElse(0);

        List<ScoringInput.AnswerScore> scores = new ArrayList<>();
        int unmarkedFlagged = 0;
        ScoringInput.ModifyOutcome modify = null;
        if (session.isPresent()) {
            List<Long> questionIds = questions.findBySessionIdOrderByPositionAsc(session.get().getId()).stream()
                    .map(VivaQuestion::getId).toList();
            List<VivaAnswer> list = questionIds.isEmpty() ? List.of() : answers.findByQuestionIdIn(questionIds);
            for (VivaAnswer answer : list.stream().sorted((a, b) -> Long.compare(a.getId(), b.getId())).toList()) {
                if (answer.getGradeStatus() == VivaAnswer.GradeStatus.PENDING) {
                    return Optional.empty();
                }
                Integer score = scoreOf(answer);
                if (score != null) {
                    scores.add(new ScoringInput.AnswerScore(answer.getId(), score));
                } else {
                    unmarkedFlagged++;
                }
            }
            Optional<ModifyTask> task = tasks.findBySessionId(session.get().getId());
            if (task.isPresent() && task.get().getStatus() == ModifyTask.Status.RUNNING) {
                return Optional.empty();
            }
            modify = task.map(VerdictService::outcome).orElse(null);
        }
        ScoringInput input = new ScoringInput(claim.getClaimedLevel(), bestCode == null ? 0 : bestCode.getLevel(),
                bestCode == null ? null : bestCode.getId(), maxAny, scores, unmarkedFlagged, modify);
        return Optional.of(new Inputs(input, session.map(VivaSession::getId).orElse(null)));
    }

    /** A faculty score replaces a flagged grade; otherwise the LLM grade counts (F3). */
    public static Integer scoreOf(VivaAnswer answer) {
        if (answer.getFacultyScore() != null) {
            return answer.getFacultyScore();
        }
        return answer.getGradeStatus() == VivaAnswer.GradeStatus.GRADED ? answer.getLlmScore() : null;
    }

    /** Only a real run counts: passed, or failed / timed out. Unavailable, not attempted or error: none (D35). */
    static ScoringInput.ModifyOutcome outcome(ModifyTask task) {
        if (task.getStatus() != ModifyTask.Status.DONE || task.getPassed() == null) {
            return null;
        }
        String run = task.getRunStatus();
        if ("passed".equals(run) || "failed".equals(run) || "timeout".equals(run)) {
            return new ScoringInput.ModifyOutcome(task.getId(), "passed".equals(run) && task.getPassed());
        }
        return null;
    }

    private void moveOpenAppeals(Verdict old, Verdict replacement) {
        for (Appeal appeal : appeals.findByVerdictIdInAndStatus(List.of(old.getId()), Appeal.Status.OPEN)) {
            appeal.moveTo(replacement.getId());
            appeals.save(appeal);
        }
    }

    static Map<String, Object> summary(Verdict v) {
        Map<String, Object> map = new LinkedHashMap<>();
        map.put("verdictId", v.getId());
        map.put("state", v.getState().name());
        map.put("ciLow", v.getCiLow());
        map.put("ciHigh", v.getCiHigh());
        map.put("needsReview", v.isNeedsReview());
        map.put("rulesVersion", v.getRulesVersion());
        return map;
    }

    private String write(Object value) {
        try {
            return json.writeValueAsString(value);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("Could not write verdict JSON", e);
        }
    }
}
