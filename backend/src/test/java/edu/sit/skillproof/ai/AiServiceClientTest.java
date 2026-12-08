package edu.sit.skillproof.ai;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.header;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.jsonPath;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withStatus;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

import com.fasterxml.jackson.databind.ObjectMapper;
import edu.sit.skillproof.common.ApiExceptionHandler.ApiException;
import edu.sit.skillproof.intake.TestIntake;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;

class AiServiceClientTest {

    MockRestServiceServer server;
    AiServiceClient client;

    @BeforeEach
    void setUp() {
        RestClient.Builder builder = RestClient.builder();
        server = MockRestServiceServer.bindTo(builder).ignoreExpectOrder(true).build();
        client = new AiServiceClient(builder, TestIntake.properties().aiService(), new ObjectMapper());
    }

    @Test
    void sendsTheServiceTokenAndSnakeCaseBodies() {
        server.expect(requestTo("http://ai.test/ai/v1/claimcheck"))
                .andExpect(header("X-Service-Token", "test-ai-service-token-123"))
                .andExpect(jsonPath("$.repo_keys[0]").value("repo-1"))
                .andRespond(withSuccess("""
                        {"skill":"java","matches":[{"repo_key":"repo-1","document_id":null,"type":"CODE",
                         "file_path":"A.java","line_start":1,"line_end":3,"rule_id":"JAVA-CLASS","level":2}]}
                        """, MediaType.APPLICATION_JSON));

        AiDtos.ClaimCheckResponse response = client.claimCheck(new AiDtos.ClaimCheckRequest(
                new AiDtos.SkillRef("java", "Java", List.of()), List.of("repo-1"), List.of()));

        assertThat(response.matches()).containsExactly(
                new AiDtos.Match("repo-1", null, "CODE", "A.java", 1, 3, "JAVA-CLASS", 2));
    }

    @Test
    void problemDetailsArePassedOnToTheStudent() {
        server.expect(requestTo("http://ai.test/ai/v1/ingest")).andRespond(withStatus(HttpStatus.PAYLOAD_TOO_LARGE)
                .contentType(MediaType.APPLICATION_PROBLEM_JSON)
                .body("{\"type\":\"https://skillproof.local/problems/repo-too-large\",\"detail\":\"The repository is 80 MB\"}"));

        assertThatThrownBy(() -> client.ingest(new AiDtos.IngestRequest("repo-1", "u", "main", null, List.of())))
                .isInstanceOfSatisfying(ApiException.class, e -> {
                    assertThat(e.getStatus()).isEqualTo(HttpStatus.PAYLOAD_TOO_LARGE);
                    assertThat(e.getProblemType()).isEqualTo("repo-too-large");
                    assertThat(e.getMessage()).isEqualTo("The repository is 80 MB");
                });
    }

    @Test
    void serverErrorsAndBadTokensBecomeBadGateway() {
        server.expect(requestTo("http://ai.test/ai/v1/explain")).andRespond(withStatus(HttpStatus.UNAUTHORIZED));

        assertThatThrownBy(() -> client.explain(new AiDtos.ExplainRequest("Java", List.of())))
                .isInstanceOfSatisfying(ApiException.class, e -> {
                    assertThat(e.getStatus()).isEqualTo(HttpStatus.BAD_GATEWAY);
                    assertThat(e.getProblemType()).isEqualTo("ai-service-error");
                });
    }

    @Test
    void vivaQuestionsAreReadFromSnakeCase() {
        server.expect(requestTo("http://ai.test/ai/v1/viva/questions"))
                .andExpect(jsonPath("$.skill_name").value("Java"))
                .andExpect(jsonPath("$.snippets[0].repo_key").value("repo-1"))
                .andExpect(jsonPath("$.max_questions").value(5))
                .andRespond(withSuccess("""
                        {"snippets":[{"evidence_id":4,"file_path":"A.java","line_start":1,"line_end":30,
                          "code":"class A {}","snippet_hash":"%s"}],
                         "questions":[{"evidence_id":4,"snippet_hash":"%s","text":"Why?","file_path":"A.java",
                          "line_start":2,"line_end":5}],
                         "discarded":1,
                         "llm_calls":[{"purpose":"viva_questions","model":"fake","prompt_hash":"%s",
                          "input_tokens":3,"output_tokens":4,"latency_ms":0,"schema_valid":true}]}
                        """.formatted("h".repeat(64), "h".repeat(64), "p".repeat(64)), MediaType.APPLICATION_JSON));

        AiDtos.QuestionsResponse response = client.vivaQuestions(new AiDtos.QuestionsRequest("Java", "seed",
                List.of(new AiDtos.SnippetRef(4, "repo-1", "A.java", 1, 3)), 5));

        assertThat(response.questions()).containsExactly(
                new AiDtos.QuestionOut(4, "h".repeat(64), "Why?", "A.java", 2, 5));
        assertThat(response.snippets().get(0).code()).isEqualTo("class A {}");
        assertThat(response.llmCalls().get(0).promptHash()).isEqualTo("p".repeat(64));
    }

    @Test
    void gradeTaskAndRunCallsMapTheirFields() {
        server.expect(requestTo("http://ai.test/ai/v1/viva/grade")).andRespond(withSuccess("""
                {"status":"FLAGGED","score":null,"quote":null,"rationale":null,"reason":"quote mismatch","llm_calls":[]}
                """, MediaType.APPLICATION_JSON));
        server.expect(requestTo("http://ai.test/ai/v1/modify/task"))
                .andExpect(jsonPath("$.task_key").value("task-9"))
                .andRespond(withSuccess("""
                        {"status":"READY","file_path":"a.py","instruction":"Add x.","original":"x = 1","reason":null,
                         "llm_calls":[]}
                        """, MediaType.APPLICATION_JSON));
        server.expect(requestTo("http://ai.test/ai/v1/modify/run")).andRespond(withSuccess("""
                {"status":"passed","passed":true,"summary":"All hidden tests passed.","output":"ok","patch":"+x",
                 "log_ref":"task-9/runs/run-1.log"}
                """, MediaType.APPLICATION_JSON));

        assertThat(client.grade(new AiDtos.GradeRequest("q", "a.py", 1, 2, "s", "a")).reason()).isEqualTo("quote mismatch");
        assertThat(client.modifyTask(new AiDtos.TaskRequest("task-9", "Python", "repo-1", "a.py", 1, 2)).instruction())
                .isEqualTo("Add x.");
        assertThat(client.modifyRun(new AiDtos.RunRequest("task-9", "x")).logRef()).isEqualTo("task-9/runs/run-1.log");
    }
}
