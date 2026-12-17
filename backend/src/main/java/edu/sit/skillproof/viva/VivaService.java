package edu.sit.skillproof.viva;

import edu.sit.skillproof.ai.AiDtos;
import edu.sit.skillproof.ai.AiServiceClient;
import edu.sit.skillproof.audit.AuditService;
import edu.sit.skillproof.claim.Claim;
import edu.sit.skillproof.claim.ClaimRepository;
import edu.sit.skillproof.claim.EvidenceItem;
import edu.sit.skillproof.claim.EvidenceItemRepository;
import edu.sit.skillproof.common.ApiExceptionHandler.ApiException;
import edu.sit.skillproof.config.VivaProperties;
import edu.sit.skillproof.consent.ConsentService;
import edu.sit.skillproof.job.Job;
import edu.sit.skillproof.job.JobService;
import edu.sit.skillproof.llm.LlmUsage;
import edu.sit.skillproof.repo.RepoFile;
import edu.sit.skillproof.repo.SourceRepo;
import edu.sit.skillproof.repo.SourceRepoRepository;
import edu.sit.skillproof.scoring.VerdictService;
import edu.sit.skillproof.skill.Skill;
import edu.sit.skillproof.skill.SkillRepository;
import edu.sit.skillproof.user.User;
import edu.sit.skillproof.user.UserRepository;
import java.time.Clock;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * CodeViva (FR-CV-1..5). A session is prepared in the background: questions from the
 * student's own code, then a modify task. The student answers one question at a time against
 * a server-side timer; each answer is graded in the background. Nothing here sets a verdict.
 */
@Service
public class VivaService {

    private static final Logger log = LoggerFactory.getLogger(VivaService.class);

    private final VivaSessionRepository sessions;
    private final VivaQuestionRepository questions;
    private final VivaAnswerRepository answers;
    private final ModifyTaskRepository tasks;
    private final ClaimRepository claims;
    private final EvidenceItemRepository evidence;
    private final SourceRepoRepository repos;
    private final SkillRepository skills;
    private final UserRepository users;
    private final AiServiceClient ai;
    private final JobService jobs;
    private final ConsentService consents;
    private final AuditService audit;
    private final LlmUsage llm;
    private final TransactionTemplate transactions;
    private final VerdictService verdicts;
    private final VivaProperties settings;
    private final Clock clock;

    public VivaService(VivaSessionRepository sessions, VivaQuestionRepository questions, VivaAnswerRepository answers,
                       ModifyTaskRepository tasks, ClaimRepository claims, EvidenceItemRepository evidence,
                       SourceRepoRepository repos, SkillRepository skills, UserRepository users, AiServiceClient ai,
                       JobService jobs, ConsentService consents, AuditService audit, LlmUsage llm,
                       TransactionTemplate transactions, VerdictService verdicts, VivaProperties settings,
                       Clock clock) {
        this.sessions = sessions;
        this.questions = questions;
        this.answers = answers;
        this.tasks = tasks;
        this.claims = claims;
        this.evidence = evidence;
        this.repos = repos;
        this.skills = skills;
        this.users = users;
        this.ai = ai;
        this.jobs = jobs;
        this.consents = consents;
        this.audit = audit;
        this.llm = llm;
        this.transactions = transactions;
        this.verdicts = verdicts;
        this.settings = settings;
        this.clock = clock;
    }

    // ------------------------------------------------------------------ views

    public record StartResult(long sessionId, Long jobId) {
    }

    public record SessionSummary(long id, VivaSession.Mode mode, VivaSession.Status status, Instant startedAt,
                                 Instant finishedAt) {
    }

    public record QuestionView(long id, int position, String text, String filePath, int lineStart, int lineEnd,
                               String snippet, int snippetStart, int timeLimitS, Instant deadline, long secondsLeft) {
    }

    public record ModifyView(ModifyTask.Status status, String filePath, String instruction, String original,
                             String unavailableReason, Instant submittedAt, Boolean passed, String runStatus,
                             String summary, String output) {
    }

    public record AnswerResult(long questionId, int position, String question, String filePath, int lineStart,
                               int lineEnd, String answer, boolean late, VivaAnswer.GradeStatus gradeStatus,
                               Integer score, String quote, String rationale) {
    }

    public record SessionView(long id, long claimId, String skillName, VivaSession.Mode mode,
                              VivaSession.Status status, String error, int questionCount, int answeredCount,
                              QuestionView current, ModifyView modify, List<AnswerResult> results,
                              Instant startedAt, Instant finishedAt) {
    }

    /** One piece of student-authored code a viva can be built from. */
    record Pick(long evidenceId, String repoKey, String filePath, Integer lineStart, Integer lineEnd) {
    }

    // ------------------------------------------------------------------ start and prepare (FR-CV-1)

    public StartResult start(long userId, long claimId, VivaSession.Mode mode) {
        consents.requireActiveConsent(userId);
        if (mode == VivaSession.Mode.LIVEPROOF) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "bad-viva-mode", "Not available",
                    "LiveProof re-checks start from a badge, not from here.");
        }
        Claim claim = claims.findByIdAndUserId(claimId, userId).orElseThrow(() -> claimNotFound(claimId));
        String actor = pseudoId(userId);

        if (mode == VivaSession.Mode.ASSESSED) {
            Optional<VivaSession> earlier = sessions.findByClaimIdAndUserIdOrderByCreatedAtDesc(claimId, userId).stream()
                    .filter(s -> s.getMode() == VivaSession.Mode.ASSESSED && s.getStatus() != VivaSession.Status.FAILED)
                    .findFirst();
            if (earlier.isPresent() && earlier.get().getStatus() != VivaSession.Status.FINISHED) {
                return new StartResult(earlier.get().getId(), null); // resume the unfinished one
            }
            if (earlier.isPresent()) {
                throw new ApiException(HttpStatus.CONFLICT, "viva-already-taken", "Viva already taken",
                        "This claim already has an assessed viva. You can still take practice vivas.");
            }
        }
        llm.requireWithinDailyCap(actor);
        return createSession(userId, claim, mode, picks(claim.getId()), actor);
    }

    /**
     * FR-LP-2: a LiveProof re-check the student accepted. Fresh questions only (no cache), fewer and
     * shorter than an assessed viva, plus one modify task, preferably on a different file than before.
     */
    public StartResult startLiveProof(long userId, long claimId) {
        consents.requireActiveConsent(userId);
        Claim claim = claims.findByIdAndUserId(claimId, userId).orElseThrow(() -> claimNotFound(claimId));
        String actor = pseudoId(userId);
        llm.requireWithinDailyCap(actor);
        return createSession(userId, claim, VivaSession.Mode.LIVEPROOF, freshFirst(claimId, userId, picks(claimId)), actor);
    }

    private StartResult createSession(long userId, Claim claim, VivaSession.Mode mode, List<Pick> picks, String actor) {
        long claimId = claim.getId();
        if (picks.isEmpty()) {
            throw new ApiException(HttpStatus.CONFLICT, "no-eligible-code", "No code to ask about yet",
                    "A viva needs code you wrote that ClaimCheck matched at level 2 or 3. Add a repository and run "
                            + "ClaimCheck again.");
        }

        return transactions.execute(status -> {
            String seed = UUID.randomUUID().toString().replace("-", "");
            VivaSession session = sessions.save(new VivaSession(userId, claimId, mode, seed, Instant.now(clock)));
            Pick first = picks.get(0);
            tasks.save(new ModifyTask(session.getId(), first.evidenceId(), first.filePath()));
            audit.record(actor, "viva_session", session.getId(), "START", null, Map.of("mode", mode.name()));
            long sessionId = session.getId();
            Job job = jobs.submit(userId, Job.Type.VIVA_PREPARE, Map.of("sessionId", sessionId),
                    () -> prepare(sessionId, picks));
            return new StartResult(sessionId, job.getId());
        });
    }

    /** Moves picks whose file already had a modify task in this claim's earlier vivas to the end. */
    List<Pick> freshFirst(long claimId, long userId, List<Pick> picks) {
        Set<String> used = new HashSet<>();
        for (VivaSession earlier : sessions.findByClaimIdAndUserIdOrderByCreatedAtDesc(claimId, userId)) {
            tasks.findBySessionId(earlier.getId()).ifPresent(t -> used.add(t.getFilePath()));
        }
        List<Pick> out = new ArrayList<>(picks.stream().filter(p -> !used.contains(p.filePath())).toList());
        picks.stream().filter(p -> used.contains(p.filePath())).forEach(out::add);
        return out;
    }

    /**
     * Student-authored code a viva may use: CODE evidence at level 2 or 3, in a ready repository,
     * in a file where the student wrote at least 30% of the lines (FR-EV-4). One pick per file,
     * strongest first.
     */
    List<Pick> picks(long claimId) {
        Map<Long, Optional<SourceRepo>> repoById = new HashMap<>();
        Set<String> files = new HashSet<>();
        List<Pick> picks = new ArrayList<>();
        evidence.findByClaimIdOrderByLevelDescFilePathAsc(claimId).stream()
                .filter(e -> e.getType() == EvidenceItem.Type.CODE && e.getLevel() >= 2 && e.getRepoId() != null)
                .filter(e -> e.getAuthoredShare() != null
                        && e.getAuthoredShare().compareTo(RepoFile.MIN_SHARE_FOR_VIVA) >= 0)
                .sorted(Comparator.comparingInt(EvidenceItem::getLevel).reversed()
                        .thenComparing(EvidenceItem::getAuthoredShare, Comparator.reverseOrder())
                        .thenComparing(EvidenceItem::getId))
                .forEach(e -> {
                    Optional<SourceRepo> repo = repoById.computeIfAbsent(e.getRepoId(), repos::findById);
                    boolean ready = repo.map(r -> r.getStatus() == SourceRepo.Status.READY).orElse(false);
                    if (ready && picks.size() < settings.maxSnippets() && files.add(e.getRepoId() + ":" + e.getFilePath())) {
                        picks.add(new Pick(e.getId(), repo.get().workspaceKey(), e.getFilePath(), e.getLineStart(),
                                e.getLineEnd()));
                    }
                });
        return picks;
    }

    /** The VIVA_PREPARE job: questions first (the student can begin), then the modify task. */
    Map<String, Object> prepare(long sessionId, List<Pick> picks) {
        VivaSession session = sessions.findById(sessionId).orElseThrow();
        Claim claim = claims.findById(session.getClaimId()).orElseThrow();
        Skill skill = skills.findById(claim.getSkillId()).orElseThrow();
        String actor = pseudoId(session.getUserId());

        boolean recheck = session.getMode() == VivaSession.Mode.LIVEPROOF;
        int limit = recheck ? settings.recheckQuestions() : settings.maxQuestions();
        int seconds = recheck ? settings.recheckQuestionTimeLimitS() : settings.questionTimeLimitS();
        int needed = Math.min(settings.minQuestions(), limit);
        List<VivaQuestion> prepared = generatedQuestions(session, skill, picks, actor, limit, seconds,
                recheck ? earlierQuestionTexts(session) : Set.of());
        boolean cached = false;
        if (prepared.size() < needed && !recheck) {
            prepared = cachedQuestions(session);
            cached = true;
        }
        if (prepared.size() < needed) {
            transactions.executeWithoutResult(status -> {
                VivaSession current = sessions.findById(sessionId).orElseThrow();
                current.failed("Questions could not be prepared for this code right now. Try again later.");
                sessions.save(current);
                tasks.findBySessionId(sessionId).ifPresent(t -> {
                    t.unavailable("The viva could not be prepared.");
                    tasks.save(t);
                });
            });
            return Map.of("sessionId", sessionId, "status", "FAILED");
        }

        List<VivaQuestion> toSave = prepared;
        transactions.executeWithoutResult(status -> {
            questions.saveAll(toSave);
            VivaSession current = sessions.findById(sessionId).orElseThrow();
            current.ready();
            sessions.save(current);
        });
        prepareTask(sessionId, skill, picks.get(0), actor);
        return Map.of("sessionId", sessionId, "questions", toSave.size(), "fromCache", cached);
    }

    private List<VivaQuestion> generatedQuestions(VivaSession session, Skill skill, List<Pick> picks, String actor,
                                                  int limit, int seconds, Set<String> excludedTexts) {
        AiDtos.QuestionsResponse response;
        try {
            response = ai.vivaQuestions(new AiDtos.QuestionsRequest(skill.getName(), session.getSeed(),
                    picks.stream().map(p -> new AiDtos.SnippetRef(p.evidenceId(), p.repoKey(), p.filePath(),
                            p.lineStart(), p.lineEnd())).toList(), settings.maxQuestions()));
        } catch (ApiException e) {
            log.warn("Viva questions for session {} could not be generated: {}", session.getId(), e.getMessage());
            return List.of();
        }
        transactions.executeWithoutResult(status -> llm.log(response.llmCalls(), actor));
        Map<Long, AiDtos.SnippetOut> snippetByEvidence = response.snippets().stream()
                .collect(Collectors.toMap(AiDtos.SnippetOut::evidenceId, Function.identity(), (a, b) -> a));
        List<VivaQuestion> out = new ArrayList<>();
        for (AiDtos.QuestionOut q : response.questions()) {
            AiDtos.SnippetOut snippet = snippetByEvidence.get(q.evidenceId());
            if (snippet == null || out.size() >= limit || excludedTexts.contains(q.text())) {
                continue;
            }
            out.add(new VivaQuestion(session.getId(), out.size() + 1, q.evidenceId(), q.snippetHash(), q.filePath(),
                    q.lineStart(), q.lineEnd(), snippet.code(), snippet.lineStart(), q.text(), seconds, false));
        }
        return out;
    }

    /** FR-LP-2 "fresh questions": every question text this student has already seen for the claim. */
    private Set<String> earlierQuestionTexts(VivaSession session) {
        List<Long> earlier = sessions.findByClaimIdAndUserIdOrderByCreatedAtDesc(session.getClaimId(), session.getUserId())
                .stream().map(VivaSession::getId).filter(id -> !id.equals(session.getId())).toList();
        if (earlier.isEmpty()) {
            return Set.of();
        }
        return questions.findBySessionIdInOrderByIdAsc(earlier).stream().map(VivaQuestion::getPromptText)
                .collect(Collectors.toSet());
    }

    /** NFR-9: if new questions cannot be generated, reuse this student's earlier ones for the same claim. */
    private List<VivaQuestion> cachedQuestions(VivaSession session) {
        List<Long> earlier = sessions.findByClaimIdAndUserIdOrderByCreatedAtDesc(session.getClaimId(), session.getUserId())
                .stream().map(VivaSession::getId).filter(id -> !id.equals(session.getId())).toList();
        if (earlier.isEmpty()) {
            return List.of();
        }
        Map<String, VivaQuestion> byText = new LinkedHashMap<>();
        questions.findBySessionIdInOrderByIdAsc(earlier).forEach(q -> byText.putIfAbsent(q.getPromptText(), q));
        List<VivaQuestion> out = new ArrayList<>();
        for (VivaQuestion q : byText.values()) {
            if (out.size() >= settings.maxQuestions()) {
                break;
            }
            out.add(new VivaQuestion(session.getId(), out.size() + 1, q.getEvidenceItemId(), q.getSnippetHash(),
                    q.getFilePath(), q.getLineStart(), q.getLineEnd(), q.getSnippetText(), q.getSnippetStart(),
                    q.getPromptText(), settings.questionTimeLimitS(), true));
        }
        return out;
    }

    private void prepareTask(long sessionId, Skill skill, Pick pick, String actor) {
        ModifyTask task = tasks.findBySessionId(sessionId).orElseThrow();
        int start = pick.lineStart() == null ? 1 : pick.lineStart();
        int end = pick.lineEnd() == null ? start : pick.lineEnd();
        AiDtos.TaskResponse response = null;
        try {
            response = ai.modifyTask(new AiDtos.TaskRequest(task.taskKey(), skill.getName(), pick.repoKey(),
                    pick.filePath(), start, end));
        } catch (ApiException e) {
            log.warn("Modify task for session {} could not be prepared: {}", sessionId, e.getMessage());
        }
        AiDtos.TaskResponse result = response;
        transactions.executeWithoutResult(status -> {
            ModifyTask current = tasks.findBySessionId(sessionId).orElseThrow();
            if (result == null) {
                current.unavailable("The modify task could not be prepared.");
            } else {
                llm.log(result.llmCalls(), actor);
                if ("READY".equals(result.status())) {
                    current.ready(result.instruction(), result.original(), current.taskKey());
                } else {
                    current.unavailable(result.reason());
                }
            }
            tasks.save(current);
        });
    }

    // ------------------------------------------------------------------ reading a session

    public List<SessionSummary> list(long userId, long claimId) {
        claims.findByIdAndUserId(claimId, userId).orElseThrow(() -> claimNotFound(claimId));
        return sessions.findByClaimIdAndUserIdOrderByCreatedAtDesc(claimId, userId).stream()
                .map(s -> new SessionSummary(s.getId(), s.getMode(), s.getStatus(), s.getStartedAt(), s.getFinishedAt()))
                .toList();
    }

    /** The session as the student sees it. Showing the current question starts its timer (FR-CV-2). */
    public SessionView view(long userId, long sessionId) {
        return transactions.execute(status -> {
            VivaSession session = own(userId, sessionId);
            List<VivaQuestion> list = questions.findBySessionIdOrderByPositionAsc(sessionId);
            Map<Long, VivaAnswer> answered = answersFor(list);
            Optional<VivaQuestion> current = session.getStatus() == VivaSession.Status.READY
                    ? list.stream().filter(q -> !answered.containsKey(q.getId())).findFirst() : Optional.empty();
            current.ifPresent(q -> {
                q.shown(Instant.now(clock));
                questions.save(q);
            });
            return toView(session, list, answered, current.orElse(null));
        });
    }

    private SessionView toView(VivaSession session, List<VivaQuestion> list, Map<Long, VivaAnswer> answered,
                               VivaQuestion current) {
        Claim claim = claims.findById(session.getClaimId()).orElseThrow();
        String skillName = skills.findById(claim.getSkillId()).map(Skill::getName).orElse("");
        QuestionView currentView = current == null ? null : questionView(session, current);
        ModifyView modify = tasks.findBySessionId(session.getId())
                .filter(t -> answered.size() == list.size() && !list.isEmpty())
                .map(t -> modifyView(session, t)).orElse(null);
        List<AnswerResult> results = session.getStatus() != VivaSession.Status.FINISHED ? List.of()
                : list.stream().map(q -> result(q, answered.get(q.getId()))).toList();
        return new SessionView(session.getId(), session.getClaimId(), skillName, session.getMode(), session.getStatus(),
                session.getLastError(), list.size(), answered.size(), currentView, modify, results,
                session.getStartedAt(), session.getFinishedAt());
    }

    private QuestionView questionView(VivaSession session, VivaQuestion q) {
        Instant deadline = deadline(session, q);
        long left = Math.max(0, deadline.getEpochSecond() - Instant.now(clock).getEpochSecond());
        return new QuestionView(q.getId(), q.getPosition(), q.getPromptText(), q.getFilePath(), q.getLineStart(),
                q.getLineEnd(), q.getSnippetText(), q.getSnippetStart(), q.getTimeLimitS() + session.getTimeExtensionS(),
                deadline, left);
    }

    /** Practice runs show the test output; assessed runs show only the summary, so the hidden tests stay hidden. */
    private ModifyView modifyView(VivaSession session, ModifyTask t) {
        boolean practice = session.getMode() == VivaSession.Mode.PRACTICE;
        boolean showCode = t.getStatus() == ModifyTask.Status.READY || t.getStatus() == ModifyTask.Status.RUNNING
                || (practice && t.getStatus() == ModifyTask.Status.DONE);
        return new ModifyView(t.getStatus(), t.getFilePath(), t.getInstruction(), showCode ? t.getOriginalText() : null,
                t.getUnavailableReason(), t.getSubmittedAt(), t.getPassed(), t.getRunStatus(), t.getRunSummary(),
                practice ? t.getRunOutput() : null);
    }

    private static AnswerResult result(VivaQuestion q, VivaAnswer a) {
        return new AnswerResult(q.getId(), q.getPosition(), q.getPromptText(), q.getFilePath(), q.getLineStart(),
                q.getLineEnd(), a == null ? null : a.getAnswerText(), a != null && a.isLate(),
                a == null ? null : a.getGradeStatus(), a == null ? null : a.getLlmScore(),
                a == null ? null : a.getLlmQuote(), a == null ? null : a.getLlmRationale());
    }

    private Instant deadline(VivaSession session, VivaQuestion q) {
        Instant shown = q.getShownAt() == null ? Instant.now(clock) : q.getShownAt();
        return shown.plusSeconds(q.getTimeLimitS() + (long) session.getTimeExtensionS());
    }

    // ------------------------------------------------------------------ answers (FR-CV-2, FR-CV-3)

    public SessionView answer(long userId, long sessionId, long questionId, String text) {
        consents.requireActiveConsent(userId);
        String actor = pseudoId(userId);
        long answerId = transactions.execute(status -> {
            VivaSession session = own(userId, sessionId);
            requireReady(session);
            List<VivaQuestion> list = questions.findBySessionIdOrderByPositionAsc(sessionId);
            Map<Long, VivaAnswer> answered = answersFor(list);
            VivaQuestion current = list.stream().filter(q -> !answered.containsKey(q.getId())).findFirst()
                    .orElseThrow(() -> new ApiException(HttpStatus.CONFLICT, "all-answered", "All answered",
                            "Every question in this viva has an answer."));
            if (current.getId() != questionId) {
                throw new ApiException(HttpStatus.CONFLICT, "not-current-question", "Not the current question",
                        "Answer the questions in order. Reload to see the current one.");
            }
            Instant now = Instant.now(clock);
            current.shown(now);
            questions.save(current);
            // A late answer is kept and flagged, never thrown away (FR-CV-2).
            boolean late = now.isAfter(deadline(session, current).plusSeconds(settings.lateGraceS()));
            VivaAnswer saved = answers.save(new VivaAnswer(current.getId(), text, now, late));
            audit.record(actor, "viva_answer", saved.getId(), "SUBMIT", null, Map.of("late", late));
            return saved.getId();
        });
        transactions.executeWithoutResult(status -> jobs.submit(userId, Job.Type.VIVA_GRADE, Map.of("answerId", answerId),
                () -> grade(answerId, actor)));
        return view(userId, sessionId);
    }

    /** The VIVA_GRADE job. If grading fails, the answer is flagged for faculty, never guessed (NFR-9). */
    Map<String, Object> grade(long answerId, String actor) {
        VivaAnswer answer = answers.findById(answerId).orElseThrow();
        VivaQuestion q = questions.findById(answer.getQuestionId()).orElseThrow();
        AiDtos.GradeResponse response = null;
        try {
            response = ai.grade(new AiDtos.GradeRequest(q.getPromptText(), q.getFilePath(), q.getLineStart(),
                    q.getLineEnd(), Objects.requireNonNullElse(q.getSnippetText(), ""), answer.getAnswerText()));
        } catch (ApiException e) {
            log.warn("Grading answer {} failed: {}", answerId, e.getMessage());
        }
        AiDtos.GradeResponse result = response;
        transactions.executeWithoutResult(status -> {
            VivaAnswer current = answers.findById(answerId).orElseThrow();
            if (result == null) {
                current.flagged("The grading service was unavailable.");
            } else {
                llm.log(result.llmCalls(), actor);
                if ("GRADED".equals(result.status()) && result.score() != null) {
                    current.graded(result.score(), result.quote(), result.rationale());
                } else {
                    current.flagged(result.reason());
                }
            }
            answers.save(current);
        });
        verdicts.recomputeForSession(q.getSessionId());
        return Map.of("answerId", answerId);
    }

    // ------------------------------------------------------------------ modify task (FR-CV-4)

    public SessionView submitModify(long userId, long sessionId, String content) {
        consents.requireActiveConsent(userId);
        String actor = pseudoId(userId);
        long taskId = transactions.execute(status -> {
            VivaSession session = own(userId, sessionId);
            requireReady(session);
            requireAllAnswered(sessionId);
            ModifyTask task = tasks.findBySessionId(sessionId).orElseThrow();
            boolean practiceRetry = session.getMode() == VivaSession.Mode.PRACTICE
                    && task.getStatus() == ModifyTask.Status.DONE;
            if (task.getStatus() != ModifyTask.Status.READY && !practiceRetry) {
                throw new ApiException(HttpStatus.CONFLICT, "modify-not-open", "Modify task not open",
                        switch (task.getStatus()) {
                            case PREPARING -> "The modify task is still being prepared.";
                            case RUNNING -> "Your change is being tested.";
                            case DONE -> "You have already submitted this modify task.";
                            default -> "There is no modify task for this viva.";
                        });
            }
            task.running(Instant.now(clock));
            tasks.save(task);
            audit.record(actor, "modify_task", task.getId(), "SUBMIT", null, Map.of("sessionId", sessionId));
            return task.getId();
        });
        transactions.executeWithoutResult(status -> jobs.submit(userId, Job.Type.MODIFY_RUN, Map.of("taskId", taskId),
                () -> runModify(taskId, content)));
        return view(userId, sessionId);
    }

    /** The MODIFY_RUN job: hidden tests run in the sandbox; pass or fail is stored with the log reference. */
    Map<String, Object> runModify(long taskId, String content) {
        ModifyTask task = tasks.findById(taskId).orElseThrow();
        AiDtos.RunResponse response = null;
        try {
            response = ai.modifyRun(new AiDtos.RunRequest(task.taskKey(), content));
        } catch (ApiException e) {
            log.warn("Modify run for task {} failed: {}", taskId, e.getMessage());
        }
        AiDtos.RunResponse result = response;
        transactions.executeWithoutResult(status -> {
            ModifyTask current = tasks.findById(taskId).orElseThrow();
            if (result == null) {
                current.notRun("The tests could not be run just now. Submit again in a minute.");
            } else {
                current.done(result.passed(), result.status(), result.summary(), result.output(), result.patch(),
                        result.logRef());
            }
            tasks.save(current);
        });
        verdicts.recomputeForSession(task.getSessionId());
        return Map.of("taskId", taskId, "passed", result != null && result.passed());
    }

    // ------------------------------------------------------------------ finishing

    public SessionView finish(long userId, long sessionId) {
        String actor = pseudoId(userId);
        transactions.executeWithoutResult(status -> {
            VivaSession session = own(userId, sessionId);
            requireReady(session);
            requireAllAnswered(sessionId);
            tasks.findBySessionId(sessionId).filter(t -> t.getStatus() == ModifyTask.Status.RUNNING).ifPresent(t -> {
                throw new ApiException(HttpStatus.CONFLICT, "modify-running", "Tests still running",
                        "Wait for the tests to finish before ending the viva.");
            });
            session.finish(Instant.now(clock));
            sessions.save(session);
            audit.record(actor, "viva_session", sessionId, "FINISH", null, Map.of("mode", session.getMode().name()));
        });
        verdicts.recomputeForSession(sessionId);
        return view(userId, sessionId);
    }

    // ------------------------------------------------------------------ helpers

    private Map<Long, VivaAnswer> answersFor(List<VivaQuestion> list) {
        if (list.isEmpty()) {
            return Map.of();
        }
        return answers.findByQuestionIdIn(list.stream().map(VivaQuestion::getId).toList()).stream()
                .collect(Collectors.toMap(VivaAnswer::getQuestionId, Function.identity(), (a, b) -> a));
    }

    private void requireAllAnswered(long sessionId) {
        List<VivaQuestion> list = questions.findBySessionIdOrderByPositionAsc(sessionId);
        if (list.isEmpty() || answersFor(list).size() < list.size()) {
            throw new ApiException(HttpStatus.CONFLICT, "questions-first", "Questions first",
                    "Answer every question before this step.");
        }
    }

    private static void requireReady(VivaSession session) {
        if (session.getStatus() != VivaSession.Status.READY) {
            throw new ApiException(HttpStatus.CONFLICT, "viva-not-open", "Viva not open",
                    session.getStatus() == VivaSession.Status.PREPARING ? "The viva is still being prepared."
                            : "This viva is closed.");
        }
    }

    private VivaSession own(long userId, long sessionId) {
        return sessions.findByIdAndUserId(sessionId, userId).orElseThrow(() ->
                new ApiException(HttpStatus.NOT_FOUND, "viva-not-found", "Viva not found",
                        "No viva " + sessionId + " for this account."));
    }

    private String pseudoId(long userId) {
        return users.findById(userId).map(User::getPseudoId).orElse(null);
    }

    private static ApiException claimNotFound(long claimId) {
        return new ApiException(HttpStatus.NOT_FOUND, "claim-not-found", "Claim not found",
                "No claim " + claimId + " for this account.");
    }
}
