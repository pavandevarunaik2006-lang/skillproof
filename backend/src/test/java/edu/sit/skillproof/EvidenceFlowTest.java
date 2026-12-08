package edu.sit.skillproof;

import static org.assertj.core.api.Assertions.assertThat;
import static org.awaitility.Awaitility.await;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.when;

import edu.sit.skillproof.ai.AiDtos;
import edu.sit.skillproof.ai.AiServiceClient;
import edu.sit.skillproof.github.GitHubApi;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;

/**
 * M1 end to end against MySQL, with GitHub and the AI service replaced by mocks:
 * consent -> GitHub sign-in -> select repo (ingest job) -> claim -> ClaimCheck job -> evidence list.
 */
@TestPropertySource(properties = {
        "skillproof.intake.github.client-id=test-client",
        "skillproof.intake.github.client-secret=test-secret",
        "skillproof.intake.github.app-slug=skillproof-test"})
class EvidenceFlowTest extends MySqlContainerTest {

    @Autowired
    TestRestTemplate http;

    @Autowired
    JdbcTemplate jdbc;

    @MockitoBean
    GitHubApi github;

    @MockitoBean
    AiServiceClient ai;

    @Test
    @SuppressWarnings("unchecked")
    void studentGetsAnEvidenceListForAClaim() {
        http.postForEntity("/api/v1/auth/register", Map.of("email", "ev@student.test", "password", "correct-horse-1",
                "name", "Evidence Student"), Map.class);
        String token = (String) http.postForEntity("/api/v1/auth/login", Map.of("email", "ev@student.test",
                "password", "correct-horse-1"), Map.class).getBody().get("accessToken");

        // No GitHub before consent (FR-AC-2)
        assertThat(call(HttpMethod.GET, "/api/v1/github/oauth/start", null, token).getStatusCode())
                .isEqualTo(HttpStatus.FORBIDDEN);
        String version = (String) call(HttpMethod.GET, "/api/v1/consents/current", null, token).getBody().get("version");
        call(HttpMethod.POST, "/api/v1/consents", Map.of("version", version), token);

        String authorizeUrl = (String) call(HttpMethod.GET, "/api/v1/github/oauth/start", null, token).getBody()
                .get("authorizeUrl");
        String state = java.net.URLDecoder.decode(authorizeUrl.substring(authorizeUrl.indexOf("state=") + 6),
                java.nio.charset.StandardCharsets.UTF_8);
        when(github.exchangeCode("code-1")).thenReturn(new GitHubApi.TokenGrant("ghu_flow", 28_800L, "ghr", 99_999L));
        when(github.currentUser("ghu_flow")).thenReturn(new GitHubApi.GitHubUser(42, "flowstudent"));
        assertThat(call(HttpMethod.POST, "/api/v1/github/oauth/callback", Map.of("code", "code-1", "state", state),
                token).getBody()).containsEntry("connected", true);
        String stored = jdbc.queryForObject("SELECT access_token_enc FROM github_connections", String.class);
        assertThat(stored).startsWith("v1:").doesNotContain("ghu_flow"); // NFR-3

        when(github.accessibleRepos("ghu_flow")).thenReturn(List.of(
                new GitHubApi.GitHubRepo(1, "flowstudent/shop", "main", 500, false, "")));
        when(github.verifiedEmails("ghu_flow")).thenReturn(List.of());
        when(ai.ingest(any())).thenAnswer(i -> new AiDtos.IngestResponse(
                ((AiDtos.IngestRequest) i.getArgument(0)).repoKey(), "b".repeat(40), 1000, 6, 6, 0,
                List.of(new AiDtos.FileAuthorship("src/OrderService.java", 20, 20))));
        Map<String, Object> selected = call(HttpMethod.POST, "/api/v1/repos", Map.of("fullName", "flowstudent/shop"),
                token).getBody();
        awaitJob(((Number) selected.get("jobId")).longValue(), token);

        Map<String, Object> claim = call(HttpMethod.POST, "/api/v1/claims", Map.of("skillCode", "transactions",
                "level", "INTERMEDIATE", "rawText", "ACID transactions"), token).getBody();
        long claimId = ((Number) claim.get("id")).longValue();
        Long repoId = jdbc.queryForObject("SELECT id FROM repositories", Long.class);
        when(ai.claimCheck(any())).thenReturn(new AiDtos.ClaimCheckResponse("transactions", List.of(
                new AiDtos.Match("repo-" + repoId, null, "CODE", "src/OrderService.java", 3, 3, "TX-ANNOTATION", 3))));
        when(ai.explain(any())).thenReturn(new AiDtos.ExplainResponse("Found TX-ANNOTATION in src/OrderService.java.",
                false, null, new AiDtos.LlmCall("explain", "fake", "c".repeat(64), 10, 5, 0, true)));
        Map<String, Object> analyse = call(HttpMethod.POST, "/api/v1/claims/" + claimId + "/analyze", null, token).getBody();
        awaitJob(((Number) analyse.get("jobId")).longValue(), token);

        Map<String, Object> list = call(HttpMethod.GET, "/api/v1/claims/" + claimId + "/evidence", null, token).getBody();
        List<Map<String, Object>> items = (List<Map<String, Object>>) list.get("items");
        assertThat(items).hasSize(1);
        assertThat(items.get(0)).containsEntry("ruleId", "TX-ANNOTATION").containsEntry("level", 3);
        assertThat((String) items.get(0).get("url")).endsWith("/src/OrderService.java#L3");
        assertThat(list.get("explanation")).isEqualTo("Found TX-ANNOTATION in src/OrderService.java.");
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM llm_calls WHERE actor_id IS NOT NULL", Integer.class))
                .isEqualTo(1);
    }

    @SuppressWarnings("unchecked")
    private void awaitJob(long jobId, String token) {
        await().atMost(Duration.ofSeconds(10)).until(() ->
                "DONE".equals(call(HttpMethod.GET, "/api/v1/jobs/" + jobId, null, token).getBody().get("status")));
    }

    @SuppressWarnings("rawtypes")
    private ResponseEntity<Map> call(HttpMethod method, String path, Object body, String token) {
        HttpHeaders headers = new HttpHeaders();
        headers.setBearerAuth(token);
        return http.exchange(path, method, new HttpEntity<>(body, headers), Map.class);
    }
}
