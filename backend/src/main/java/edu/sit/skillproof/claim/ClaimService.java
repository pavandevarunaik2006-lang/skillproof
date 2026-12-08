package edu.sit.skillproof.claim;

import edu.sit.skillproof.ai.AiDtos;
import edu.sit.skillproof.ai.AiServiceClient;
import edu.sit.skillproof.audit.AuditService;
import edu.sit.skillproof.common.ApiExceptionHandler.ApiException;
import edu.sit.skillproof.config.IntakeProperties;
import edu.sit.skillproof.consent.ConsentService;
import edu.sit.skillproof.document.Document;
import edu.sit.skillproof.document.DocumentRepository;
import edu.sit.skillproof.job.Job;
import edu.sit.skillproof.job.JobService;
import edu.sit.skillproof.llm.LlmCall;
import edu.sit.skillproof.llm.LlmCallRepository;
import edu.sit.skillproof.repo.RepoFile;
import edu.sit.skillproof.repo.RepoFileRepository;
import edu.sit.skillproof.repo.SourceRepo;
import edu.sit.skillproof.repo.SourceRepoRepository;
import edu.sit.skillproof.scoring.VerdictService;
import edu.sit.skillproof.skill.Skill;
import edu.sit.skillproof.skill.SkillRepository;
import edu.sit.skillproof.user.User;
import edu.sit.skillproof.user.UserRepository;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Claims and ClaimCheck (FR-CC-1..4).
 *
 * <p>ClaimCheck is rule-based (analyzers in the AI service). The LLM only rephrases the
 * stored matches into an explanation; it never sees a verdict and sets nothing (principle 1).
 */
@Service
public class ClaimService {

    private final ClaimRepository claims;
    private final EvidenceItemRepository evidence;
    private final SkillRepository skills;
    private final SourceRepoRepository repos;
    private final RepoFileRepository repoFiles;
    private final DocumentRepository documents;
    private final LlmCallRepository llmCalls;
    private final UserRepository users;
    private final AiServiceClient ai;
    private final JobService jobs;
    private final ConsentService consents;
    private final AuditService audit;
    private final TransactionTemplate transactions;
    private final VerdictService verdicts;
    private final String githubWebUrl;
    private final Clock clock;

    public ClaimService(ClaimRepository claims, EvidenceItemRepository evidence, SkillRepository skills,
                        SourceRepoRepository repos, RepoFileRepository repoFiles, DocumentRepository documents,
                        LlmCallRepository llmCalls, UserRepository users, AiServiceClient ai, JobService jobs, ConsentService consents,
                        AuditService audit, TransactionTemplate transactions, VerdictService verdicts,
                        IntakeProperties properties, Clock clock) {
        this.claims = claims;
        this.evidence = evidence;
        this.skills = skills;
        this.repos = repos;
        this.repoFiles = repoFiles;
        this.documents = documents;
        this.llmCalls = llmCalls;
        this.users = users;
        this.ai = ai;
        this.jobs = jobs;
        this.consents = consents;
        this.audit = audit;
        this.transactions = transactions;
        this.verdicts = verdicts;
        this.githubWebUrl = properties.github().webUrl();
        this.clock = clock;
    }

    public record SkillCandidate(String code, String name, String category, double score) {
    }

    public record Normalisation(String text, List<SkillCandidate> candidates, boolean confident) {
    }

    public record ClaimView(Long id, String skillCode, String skillName, Claim.Level level, String rawText,
                            Claim.Status status, int evidenceCount, Integer maxLevel, Instant analyzedAt,
                            Instant createdAt) {
    }

    public record EvidenceView(Long id, EvidenceItem.Type type, String source, String filePath, Integer lineStart,
                               Integer lineEnd, String ruleId, int level, BigDecimal authoredShare,
                               boolean belowAuthorshipThreshold, String url) {
    }

    public record EvidenceList(ClaimView claim, String explanation, boolean explanationFallback,
                               List<EvidenceView> items) {
    }

    public record AnalyzeResult(long claimId, long jobId) {
    }

    /** FR-CC-1: suggests skills for free text. The student confirms one; nothing is saved here. */
    public Normalisation normalise(long userId, String text) {
        consents.requireActiveConsent(userId);
        List<Skill> all = skills.findAll();
        AiDtos.NormalizeResponse response = ai.normalize(new AiDtos.NormalizeRequest(text,
                all.stream().map(ClaimService::skillRef).toList()));
        Map<String, Skill> byCode = all.stream().collect(Collectors.toMap(Skill::getCode, Function.identity()));
        List<SkillCandidate> candidates = response.candidates().stream()
                .filter(c -> byCode.containsKey(c.code()))
                .map(c -> new SkillCandidate(c.code(), byCode.get(c.code()).getName(),
                        byCode.get(c.code()).getCategory(), c.score()))
                .toList();
        return new Normalisation(text, candidates, response.confident());
    }

    public ClaimView create(long userId, String actorPseudoId, String skillCode, Claim.Level level, String rawText) {
        consents.requireActiveConsent(userId);
        Skill skill = skills.findByCode(skillCode).orElseThrow(() ->
                new ApiException(HttpStatus.BAD_REQUEST, "unknown-skill", "Unknown skill",
                        "Choose a skill from the list."));
        return transactions.execute(status -> {
            if (claims.existsByUserIdAndSkillId(userId, skill.getId())) {
                throw new ApiException(HttpStatus.CONFLICT, "duplicate-claim", "Already claimed",
                        "You already have a claim for " + skill.getName() + ".");
            }
            Claim claim = claims.save(new Claim(userId, skill.getId(), level, rawText.strip()));
            audit.record(actorPseudoId, "claim", claim.getId(), "CREATE", null,
                    Map.of("skill", skill.getCode(), "level", level.name()));
            return view(claim, skill);
        });
    }

    public List<ClaimView> list(long userId) {
        Map<Long, Skill> byId = skills.findAll().stream().collect(Collectors.toMap(Skill::getId, Function.identity()));
        return claims.findByUserIdOrderByCreatedAtDesc(userId).stream()
                .map(c -> view(c, byId.get(c.getSkillId())))
                .toList();
    }

    /** FR-CC-2: starts a CLAIMCHECK job over the student's ingested repos and uploaded documents. */
    public AnalyzeResult analyse(long userId, long claimId) {
        consents.requireActiveConsent(userId);
        Claim claim = ownClaim(userId, claimId);
        Job job = jobs.submit(userId, Job.Type.CLAIMCHECK, Map.of("claimId", claimId),
                () -> runClaimCheck(userId, claim.getId()));
        return new AnalyzeResult(claimId, job.getId());
    }

    /** The CLAIMCHECK job's work. Replaces the claim's evidence with a fresh run. */
    Map<String, Object> runClaimCheck(long userId, long claimId) {
        consents.requireActiveConsent(userId);
        Claim claim = ownClaim(userId, claimId);
        Skill skill = skills.findById(claim.getSkillId()).orElseThrow();
        List<SourceRepo> ready = repos.findByUserIdAndStatus(userId, SourceRepo.Status.READY);
        List<Document> docs = documents.findByUserIdOrderByCreatedAtDesc(userId);

        AiDtos.ClaimCheckResponse found = ai.claimCheck(new AiDtos.ClaimCheckRequest(skillRef(skill),
                ready.stream().map(SourceRepo::workspaceKey).toList(),
                docs.stream().map(d -> new AiDtos.DocumentRef(d.getId(), d.getKind().name(), d.getFilename(),
                        d.getText())).toList()));
        List<EvidenceItem> items = toEvidence(claimId, found.matches(), ready);

        transactions.executeWithoutResult(status -> {
            evidence.deleteByClaimId(claimId);
            evidence.saveAll(items);
        });

        AiDtos.ExplainResponse explained = ai.explain(new AiDtos.ExplainRequest(skill.getName(), items.stream()
                .map(i -> new AiDtos.Fact(i.getRuleId(), i.getFilePath(), i.getLineStart(), i.getLineEnd(), i.getLevel()))
                .toList()));
        String actor = claimOwnerPseudoId(userId);
        transactions.executeWithoutResult(status -> {
            Claim current = claims.findById(claimId).orElseThrow();
            current.analysed(explained.explanation(), explained.usedFallback(), Instant.now(clock));
            claims.save(current);
            if (explained.llmCall() != null) {
                AiDtos.LlmCall call = explained.llmCall();
                llmCalls.save(new LlmCall(call.purpose(), call.model(), call.promptHash(), call.inputTokens(),
                        call.outputTokens(), call.latencyMs(), call.schemaValid(), actor));
            }
        });
        verdicts.recompute(claimId);
        int maxLevel = items.stream().mapToInt(EvidenceItem::getLevel).max().orElse(0);
        return Map.of("claimId", claimId, "evidenceCount", items.size(), "maxLevel", maxLevel);
    }

    /** FR-CC-3: the evidence list. Students see their own claims; faculty and admins can see any. */
    public EvidenceList evidenceList(long viewerId, boolean isStaff, long claimId) {
        Claim claim = isStaff ? claims.findById(claimId).orElseThrow(() -> notFound(claimId)) : ownClaim(viewerId, claimId);
        Skill skill = skills.findById(claim.getSkillId()).orElseThrow();
        List<EvidenceItem> items = evidence.findByClaimIdOrderByLevelDescFilePathAsc(claimId);
        Map<Long, SourceRepo> repoById = new HashMap<>();
        Map<Long, Document> documentById = new HashMap<>();
        items.forEach(i -> {
            if (i.getRepoId() != null) {
                repoById.computeIfAbsent(i.getRepoId(), id -> repos.findById(id).orElse(null));
            }
            if (i.getDocumentId() != null) {
                documentById.computeIfAbsent(i.getDocumentId(), id -> documents.findById(id).orElse(null));
            }
        });
        List<EvidenceView> views = items.stream().map(i -> evidenceView(i, repoById.get(i.getRepoId()),
                documentById.get(i.getDocumentId()))).toList();
        return new EvidenceList(view(claim, skill), claim.getExplanation(), claim.isExplanationFallback(), views);
    }

    private List<EvidenceItem> toEvidence(long claimId, List<AiDtos.Match> matches, List<SourceRepo> ready) {
        Map<String, SourceRepo> byKey = ready.stream().collect(Collectors.toMap(SourceRepo::workspaceKey, r -> r));
        Map<Long, Map<String, RepoFile>> filesByRepo = new HashMap<>();
        List<EvidenceItem> items = new ArrayList<>();
        for (AiDtos.Match m : matches) {
            EvidenceItem.Type type = EvidenceItem.Type.valueOf(m.type());
            if (m.documentId() != null) {
                // FR-EV-3: documents are never above level 1, whatever the analyzer says.
                items.add(new EvidenceItem(claimId, null, m.documentId(), type, m.filePath(), m.lineStart(),
                        m.lineEnd(), m.ruleId(), 1, null));
                continue;
            }
            SourceRepo repo = byKey.get(m.repoKey());
            if (repo == null) {
                continue; // not one of this student's ready repos: ignore rather than trust it
            }
            RepoFile file = filesByRepo.computeIfAbsent(repo.getId(), id -> repoFiles.findByRepoId(id).stream()
                    .collect(Collectors.toMap(RepoFile::getPath, f -> f, (a, b) -> a))).get(m.filePath());
            items.add(new EvidenceItem(claimId, repo.getId(), null, type, m.filePath(), m.lineStart(), m.lineEnd(),
                    m.ruleId(), Math.max(1, Math.min(3, m.level())), file == null ? null : file.share()));
        }
        return items;
    }

    private EvidenceView evidenceView(EvidenceItem item, SourceRepo repo, Document document) {
        String source = repo != null ? repo.getGithubFullName() : document != null ? document.getFilename() : "removed";
        String url = null;
        if (repo != null && repo.getHeadSha() != null && item.getLineStart() != null) {
            url = githubWebUrl + "/" + repo.getGithubFullName() + "/blob/" + repo.getHeadSha() + "/" + item.getFilePath()
                    + "#L" + item.getLineStart()
                    + (item.getLineEnd() != null && !item.getLineEnd().equals(item.getLineStart()) ? "-L" + item.getLineEnd() : "");
        }
        boolean below = item.getAuthoredShare() != null && item.getAuthoredShare().compareTo(RepoFile.MIN_SHARE_FOR_VIVA) < 0;
        return new EvidenceView(item.getId(), item.getType(), source, item.getFilePath(), item.getLineStart(),
                item.getLineEnd(), item.getRuleId(), item.getLevel(), item.getAuthoredShare(), below, url);
    }

    private ClaimView view(Claim claim, Skill skill) {
        List<EvidenceItem> items = claim.getId() == null ? List.of() : evidence.findByClaimIdOrderByLevelDescFilePathAsc(claim.getId());
        Integer max = items.isEmpty() ? null : items.get(0).getLevel();
        return new ClaimView(claim.getId(), skill.getCode(), skill.getName(), claim.getClaimedLevel(), claim.getRawText(),
                claim.getStatus(), items.size(), max, claim.getAnalyzedAt(), claim.getCreatedAt());
    }

    private Claim ownClaim(long userId, long claimId) {
        return claims.findByIdAndUserId(claimId, userId).orElseThrow(() -> notFound(claimId));
    }

    private String claimOwnerPseudoId(long userId) {
        return users.findById(userId).map(User::getPseudoId).orElse(null);
    }

    private static ApiException notFound(long claimId) {
        return new ApiException(HttpStatus.NOT_FOUND, "claim-not-found", "Claim not found", "No claim " + claimId + ".");
    }

    private static AiDtos.SkillRef skillRef(Skill skill) {
        return new AiDtos.SkillRef(skill.getCode(), skill.getName(), skill.aliasList());
    }
}
