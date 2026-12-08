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
}
