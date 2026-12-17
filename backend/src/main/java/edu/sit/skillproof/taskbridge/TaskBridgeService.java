package edu.sit.skillproof.taskbridge;

import edu.sit.skillproof.ai.AiDtos;
import edu.sit.skillproof.ai.AiServiceClient;
import edu.sit.skillproof.common.ApiExceptionHandler.ApiException;
import edu.sit.skillproof.graph.GapReport;
import edu.sit.skillproof.graph.SkillGraphService;
import edu.sit.skillproof.job.Job;
import edu.sit.skillproof.job.JobService;
import edu.sit.skillproof.llm.LlmUsage;
import edu.sit.skillproof.skill.Skill;
import edu.sit.skillproof.skill.SkillRepository;
import edu.sit.skillproof.user.User;
import edu.sit.skillproof.user.UserRepository;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * TaskBridge (FR-TB-1, FR-TB-2): the gap report with practice challenges for each gap. A challenge
 * is written by the LLM and kept only if the sandbox showed its reference passing its hidden tests
 * (D50); students see only READY challenges and never the tests or the reference. Attempts are
 * practice and are never an input to a verdict (principle 1).
 */
@Service
public class TaskBridgeService {

    private static final Logger log = LoggerFactory.getLogger(TaskBridgeService.class);

    /** At most this many READY challenges per skill and language; more are not generated. */
    public static final int MAX_PER_SKILL = 3;
    /** A challenge still GENERATING after this long is treated as lost (its job died). */
    static final Duration GENERATION_TIMEOUT = Duration.ofMinutes(10);
    public static final int MAX_ATTEMPT_CHARS = 200_000;

    private final SkillGraphService graph;
    private final SkillRepository skills;
    private final ChallengeRepository challenges;
    private final ChallengeAttemptRepository attempts;
    private final UserRepository users;
    private final AiServiceClient ai;
    private final JobService jobs;
    private final LlmUsage llm;
    private final TransactionTemplate transactions;
    private final Clock clock;

    public TaskBridgeService(SkillGraphService graph, SkillRepository skills, ChallengeRepository challenges,
                             ChallengeAttemptRepository attempts, UserRepository users, AiServiceClient ai,
                             JobService jobs, LlmUsage llm, TransactionTemplate transactions, Clock clock) {
        this.graph = graph;
        this.skills = skills;
        this.challenges = challenges;
        this.attempts = attempts;
        this.users = users;
        this.ai = ai;
        this.jobs = jobs;
        this.llm = llm;
        this.transactions = transactions;
        this.clock = clock;
    }

    // ------------------------------------------------------------------ views

    /** {@code challengeLanguage} is null when the sandbox cannot test this skill yet. */
    public record GapItemView(GapReport.Item item, String challengeLanguage, int readyChallenges) {
    }

    public record GapView(String roleCode, String roleName, String language, int met, int total,
                          List<GapItemView> items) {
    }

    public record ChallengeSummary(long id, String title, Challenge.Status status) {
    }

    /** {@code generating}: a new challenge is being written and checked; poll the list again. */
    public record SkillChallenges(String skillCode, String skillName, String language, boolean generating,
                                  boolean canRequestMore, List<ChallengeSummary> challenges) {
    }

    public record AttemptView(long id, ChallengeAttempt.Status status, String runStatus, Boolean passed,
                              String output, Instant createdAt) {
    }

    public record ChallengeView(long id, String skillCode, String skillName, String language, String title,
                                String statement, String filePath, String starter, List<AttemptView> attempts) {
    }

    public record RequestResult(long challengeId, Long jobId) {
    }

    public record AttemptResult(long attemptId, long jobId) {
    }

    // ------------------------------------------------------------------ gap report (FR-TB-1)

    public GapView gap(long studentId, String roleCode) {
        SkillGraphService.Gap gap = graph.gap(studentId, roleCode);
        Map<String, Integer> readyByKey = new HashMap<>();
        challenges.findByStatusOrderByIdAsc(Challenge.Status.READY)
                .forEach(c -> readyByKey.merge(c.getSkillId() + ":" + c.getLanguage(), 1, Integer::sum));
        List<GapItemView> items = gap.items().stream().map(item -> {
            String language = ChallengeLanguage.forSkill(item.code(), gap.language());
            int ready = language == null ? 0 : readyByKey.getOrDefault(item.skillId() + ":" + language, 0);
            return new GapItemView(item, language, ready);
        }).toList();
        return new GapView(gap.roleCode(), gap.roleName(), gap.language(), gap.met(), gap.total(), items);
    }

    // ------------------------------------------------------------------ challenges (FR-TB-2)

    public SkillChallenges list(String skillCode, String language) {
        return transactions.execute(status -> {
            Skill skill = skill(skillCode);
            requireSupported(skill, language);
            List<Challenge> rows = expireLost(challenges.findBySkillIdAndLanguageOrderByIdAsc(skill.getId(), language));
            List<ChallengeSummary> ready = rows.stream().filter(c -> c.getStatus() == Challenge.Status.READY)
                    .map(c -> new ChallengeSummary(c.getId(), c.getTitle(), c.getStatus())).toList();
            boolean generating = rows.stream().anyMatch(c -> c.getStatus() == Challenge.Status.GENERATING);
            return new SkillChallenges(skill.getCode(), skill.getName(), language, generating,
                    !generating && ready.size() < MAX_PER_SKILL, ready);
        });
    }

    /** Starts writing one more challenge for the skill, unless one is already being written or there are enough. */
    public RequestResult request(long studentId, String skillCode, String language) {
        String actor = pseudoId(studentId);
        llm.requireWithinDailyCap(actor);
        return transactions.execute(status -> {
            Skill skill = skill(skillCode);
            requireSupported(skill, language);
            List<Challenge> rows = expireLost(challenges.findBySkillIdAndLanguageOrderByIdAsc(skill.getId(), language));
            for (Challenge c : rows) {
                if (c.getStatus() == Challenge.Status.GENERATING) {
                    return new RequestResult(c.getId(), null);
                }
            }
            if (rows.stream().filter(c -> c.getStatus() == Challenge.Status.READY).count() >= MAX_PER_SKILL) {
                throw new ApiException(HttpStatus.CONFLICT, "enough-challenges", "Enough challenges",
                        "This skill already has " + MAX_PER_SKILL + " practice challenges in " + language + ".");
            }
            String seed = UUID.randomUUID().toString().replace("-", "");
            Challenge saved = challenges.save(new Challenge(skill.getId(), language, seed));
            long challengeId = saved.getId();
            Job job = jobs.submit(studentId, Job.Type.CHALLENGE_GENERATE, Map.of("challengeId", challengeId),
                    () -> generate(challengeId, actor));
            return new RequestResult(challengeId, job.getId());
        });
    }

    /** The CHALLENGE_GENERATE job. */
    Map<String, Object> generate(long challengeId, String actor) {
        Challenge challenge = challenges.findById(challengeId).orElseThrow();
        Skill skill = skills.findById(challenge.getSkillId()).orElseThrow();
        AiDtos.ChallengeResponse response = null;
        try {
            response = ai.challenge(new AiDtos.ChallengeRequest(challenge.getLanguage(), skill.getName(),
                    skill.getCode(), challenge.getSeed()));
        } catch (ApiException e) {
            log.warn("Challenge {} could not be generated: {}", challengeId, e.getMessage());
        }
        AiDtos.ChallengeResponse result = response;
        return transactions.execute(status -> {
            Challenge current = challenges.findById(challengeId).orElseThrow();
            if (result == null) {
                current.rejected("The AI service could not be reached.");
            } else {
                llm.log(result.llmCalls(), actor);
                if ("READY".equals(result.status())) {
                    current.ready(result.title(), result.statement(), result.fileName(), result.starter(),
                            result.testName(), result.tests(), result.solution());
                } else {
                    current.rejected(result.reason());
                }
            }
            challenges.save(current);
            return Map.<String, Object>of("challengeId", challengeId, "status", current.getStatus().name());
        });
    }

    public ChallengeView view(long studentId, long challengeId) {
        return transactions.execute(status -> {
            Challenge c = ready(challengeId);
            Skill skill = skills.findById(c.getSkillId()).orElseThrow();
            List<AttemptView> mine = attempts.findTop10ByChallengeIdAndUserIdOrderByIdDesc(challengeId, studentId)
                    .stream().map(TaskBridgeService::attemptView).toList();
            return new ChallengeView(c.getId(), skill.getCode(), skill.getName(), c.getLanguage(), c.getTitle(),
                    c.getStatement(), c.getFilePath(), c.getStarterCode(), mine);
        });
    }

    /** Runs the hidden tests on the student's file in the sandbox (CHALLENGE_RUN job). One run at a time. */
    public AttemptResult attempt(long studentId, long challengeId, String content) {
        return transactions.execute(status -> {
            Challenge c = ready(challengeId);
            if (attempts.existsByChallengeIdAndUserIdAndStatus(challengeId, studentId, ChallengeAttempt.Status.RUNNING)) {
                throw new ApiException(HttpStatus.CONFLICT, "attempt-running", "Tests still running",
                        "Wait for your last run to finish.");
            }
            ChallengeAttempt saved = attempts.save(new ChallengeAttempt(c.getId(), studentId, content));
            long attemptId = saved.getId();
            Job job = jobs.submit(studentId, Job.Type.CHALLENGE_RUN, Map.of("attemptId", attemptId),
                    () -> runAttempt(attemptId));
            return new AttemptResult(attemptId, job.getId());
        });
    }

    /** The CHALLENGE_RUN job. A sandbox outage is recorded as an error, never as a failed attempt. */
    Map<String, Object> runAttempt(long attemptId) {
        ChallengeAttempt attempt = attempts.findById(attemptId).orElseThrow();
        Challenge c = challenges.findById(attempt.getChallengeId()).orElseThrow();
        AiDtos.AttemptResponse response;
        try {
            response = ai.challengeRun(new AiDtos.AttemptRequest(c.getLanguage(), c.getFilePath(),
                    attempt.getContent(), c.testName(), c.testContent()));
        } catch (ApiException e) {
            response = new AiDtos.AttemptResponse("error", false, "The tests could not be run. Try again later.", "");
        }
        AiDtos.AttemptResponse result = response;
        return transactions.execute(status -> {
            ChallengeAttempt current = attempts.findById(attemptId).orElseThrow();
            current.done(result.status(), result.passed(), result.summary() + (result.output().isBlank() ? ""
                    : "\n\n" + result.output()));
            attempts.save(current);
            return Map.<String, Object>of("attemptId", attemptId, "passed", result.passed());
        });
    }

    // ------------------------------------------------------------------ helpers

    private List<Challenge> expireLost(List<Challenge> rows) {
        Instant cutoff = Instant.now(clock).minus(GENERATION_TIMEOUT);
        for (Challenge c : rows) {
            if (c.getStatus() == Challenge.Status.GENERATING && c.getCreatedAt() != null
                    && c.getCreatedAt().isBefore(cutoff)) {
                c.rejected("Generation did not finish.");
                challenges.save(c);
            }
        }
        return rows;
    }

    private Challenge ready(long challengeId) {
        return challenges.findById(challengeId).filter(c -> c.getStatus() == Challenge.Status.READY)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "challenge-not-found", "Challenge not found",
                        "No practice challenge " + challengeId + "."));
    }

    private Skill skill(String code) {
        return skills.findByCode(code).orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "skill-not-found",
                "Skill not found", "No skill " + code + "."));
    }

    /** Fixed-language skills must use their language; neutral ones may use any role's language. */
    private void requireSupported(Skill skill, String language) {
        String fixed = ChallengeLanguage.FIXED.get(skill.getCode());
        boolean neutral = ChallengeLanguage.NEUTRAL.contains(skill.getCode());
        boolean ok = fixed != null ? fixed.equals(language)
                : neutral && List.of("python", "node", "java").contains(language);
        if (!ok) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "no-challenges", "No tested challenges",
                    "Practice challenges for " + skill.getName() + " are not available in " + language + ".");
        }
    }

    private static AttemptView attemptView(ChallengeAttempt a) {
        return new AttemptView(a.getId(), a.getStatus(), a.getRunStatus(), a.getPassed(), a.getOutput(),
                a.getCreatedAt());
    }

    private String pseudoId(long userId) {
        return users.findById(userId).map(User::getPseudoId).orElse(null);
    }
}
