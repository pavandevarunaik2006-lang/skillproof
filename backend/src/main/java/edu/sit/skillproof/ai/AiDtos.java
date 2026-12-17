package edu.sit.skillproof.ai;

import com.fasterxml.jackson.annotation.JsonProperty;
import java.util.List;

/** Request and response bodies of the internal AI service (ai-service/app/routes.py), snake_case on the wire. */
public final class AiDtos {

    private AiDtos() {
    }

    public record IngestRequest(@JsonProperty("repo_key") String repoKey,
                                @JsonProperty("clone_url") String cloneUrl,
                                String branch,
                                String token,
                                @JsonProperty("author_emails") List<String> authorEmails) {
    }

    public record FileAuthorship(String path,
                                 @JsonProperty("total_lines") int totalLines,
                                 @JsonProperty("student_lines") int studentLines) {
    }

    public record IngestResponse(@JsonProperty("repo_key") String repoKey,
                                 @JsonProperty("head_sha") String headSha,
                                 @JsonProperty("size_bytes") long sizeBytes,
                                 @JsonProperty("total_commits") int totalCommits,
                                 @JsonProperty("student_commits") int studentCommits,
                                 @JsonProperty("student_merges") int studentMerges,
                                 List<FileAuthorship> files) {
    }

    public record SkillRef(String code, String name, List<String> aliases) {
    }

    public record DocumentRef(@JsonProperty("document_id") long documentId, String kind, String filename,
                              String text) {
    }

    public record ClaimCheckRequest(SkillRef skill,
                                    @JsonProperty("repo_keys") List<String> repoKeys,
                                    List<DocumentRef> documents) {
    }

    public record Match(@JsonProperty("repo_key") String repoKey,
                        @JsonProperty("document_id") Long documentId,
                        String type,
                        @JsonProperty("file_path") String filePath,
                        @JsonProperty("line_start") Integer lineStart,
                        @JsonProperty("line_end") Integer lineEnd,
                        @JsonProperty("rule_id") String ruleId,
                        int level) {
    }

    public record ClaimCheckResponse(String skill, List<Match> matches) {
    }

    public record NormalizeRequest(String text, List<SkillRef> skills) {
    }

    public record Candidate(String code, String name, double score) {
    }

    public record NormalizeResponse(List<Candidate> candidates, boolean confident) {
    }

    public record Fact(@JsonProperty("rule_id") String ruleId,
                       @JsonProperty("file_path") String filePath,
                       @JsonProperty("line_start") Integer lineStart,
                       @JsonProperty("line_end") Integer lineEnd,
                       int level) {
    }

    public record ExplainRequest(@JsonProperty("skill_name") String skillName, List<Fact> facts) {
    }

    /** One LLM call, logged by the backend to llm_calls (D7). */
    public record LlmCall(String purpose, String model,
                          @JsonProperty("prompt_hash") String promptHash,
                          @JsonProperty("input_tokens") int inputTokens,
                          @JsonProperty("output_tokens") int outputTokens,
                          @JsonProperty("latency_ms") int latencyMs,
                          @JsonProperty("schema_valid") boolean schemaValid) {
    }

    public record ExplainResponse(String explanation,
                                  @JsonProperty("used_fallback") boolean usedFallback,
                                  @JsonProperty("rejected_reason") String rejectedReason,
                                  @JsonProperty("llm_call") LlmCall llmCall) {
    }

    // ------------------------------------------------------------------ CodeViva (M2)

    public record SnippetRef(@JsonProperty("evidence_id") long evidenceId,
                             @JsonProperty("repo_key") String repoKey,
                             @JsonProperty("file_path") String filePath,
                             @JsonProperty("line_start") Integer lineStart,
                             @JsonProperty("line_end") Integer lineEnd) {
    }

    public record QuestionsRequest(@JsonProperty("skill_name") String skillName, String seed,
                                   List<SnippetRef> snippets,
                                   @JsonProperty("max_questions") int maxQuestions) {
    }

    public record SnippetOut(@JsonProperty("evidence_id") long evidenceId,
                             @JsonProperty("file_path") String filePath,
                             @JsonProperty("line_start") int lineStart,
                             @JsonProperty("line_end") int lineEnd,
                             String code,
                             @JsonProperty("snippet_hash") String snippetHash) {
    }

    public record QuestionOut(@JsonProperty("evidence_id") long evidenceId,
                              @JsonProperty("snippet_hash") String snippetHash,
                              String text,
                              @JsonProperty("file_path") String filePath,
                              @JsonProperty("line_start") int lineStart,
                              @JsonProperty("line_end") int lineEnd) {
    }

    public record QuestionsResponse(List<SnippetOut> snippets, List<QuestionOut> questions, int discarded,
                                    @JsonProperty("llm_calls") List<LlmCall> llmCalls) {
    }

    public record GradeRequest(String question,
                               @JsonProperty("file_path") String filePath,
                               @JsonProperty("line_start") int lineStart,
                               @JsonProperty("line_end") int lineEnd,
                               String snippet, String answer) {
    }

    public record GradeResponse(String status, Integer score, String quote, String rationale, String reason,
                                @JsonProperty("llm_calls") List<LlmCall> llmCalls) {
    }

    public record TaskRequest(@JsonProperty("task_key") String taskKey,
                              @JsonProperty("skill_name") String skillName,
                              @JsonProperty("repo_key") String repoKey,
                              @JsonProperty("file_path") String filePath,
                              @JsonProperty("line_start") int lineStart,
                              @JsonProperty("line_end") int lineEnd) {
    }

    public record TaskResponse(String status,
                               @JsonProperty("file_path") String filePath,
                               String instruction, String original, String reason,
                               @JsonProperty("llm_calls") List<LlmCall> llmCalls) {
    }

    public record RunRequest(@JsonProperty("task_key") String taskKey, String content) {
    }

    public record RunResponse(String status, boolean passed, String summary, String output, String patch,
                              @JsonProperty("log_ref") String logRef) {
    }

    // ------------------------------------------------------------------ TaskBridge (M4)

    public record ChallengeRequest(String language,
                                   @JsonProperty("skill_name") String skillName,
                                   @JsonProperty("skill_code") String skillCode,
                                   String seed) {
    }

    public record ChallengeResponse(String status, String title, String statement,
                                    @JsonProperty("file_name") String fileName,
                                    String starter,
                                    @JsonProperty("test_name") String testName,
                                    String tests, String solution, String reason,
                                    @JsonProperty("llm_calls") List<LlmCall> llmCalls) {
    }

    public record AttemptRequest(String language,
                                 @JsonProperty("file_name") String fileName,
                                 String content,
                                 @JsonProperty("test_name") String testName,
                                 String tests) {
    }

    public record AttemptResponse(String status, boolean passed, String summary, String output) {
    }
}
