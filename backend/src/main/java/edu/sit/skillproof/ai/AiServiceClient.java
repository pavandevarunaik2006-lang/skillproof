package edu.sit.skillproof.ai;

import org.springframework.beans.factory.annotation.Autowired;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import edu.sit.skillproof.ai.AiDtos.ClaimCheckRequest;
import edu.sit.skillproof.ai.AiDtos.ClaimCheckResponse;
import edu.sit.skillproof.ai.AiDtos.ExplainRequest;
import edu.sit.skillproof.ai.AiDtos.ExplainResponse;
import edu.sit.skillproof.ai.AiDtos.IngestRequest;
import edu.sit.skillproof.ai.AiDtos.IngestResponse;
import edu.sit.skillproof.ai.AiDtos.NormalizeRequest;
import edu.sit.skillproof.ai.AiDtos.NormalizeResponse;
import edu.sit.skillproof.common.ApiExceptionHandler.ApiException;
import edu.sit.skillproof.config.IntakeProperties;
import java.time.Duration;
import java.util.function.Supplier;
import org.springframework.http.HttpStatus;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;

/**
 * Calls the internal AI service with the shared service token (NFR-4). Its problem details
 * (for example "repo-too-large") are passed on to the student; if it cannot be reached the
 * caller gets 503 "ai-service-unavailable".
 */
@Component
public class AiServiceClient {

    private final RestClient http;
    private final ObjectMapper json;

    @Autowired
    public AiServiceClient(IntakeProperties properties, RestClient.Builder builder, ObjectMapper json) {
        this(builder.clone().requestFactory(timeouts(properties.aiService())), properties.aiService(), json);
    }

    /** For tests: the builder already carries its request factory (for example a mock server). */
    AiServiceClient(RestClient.Builder builder, IntakeProperties.AiService settings, ObjectMapper json) {
        this.http = builder.baseUrl(settings.url())
                .defaultHeader("X-Service-Token", settings.token())
                .build();
        this.json = json;
    }

    private static SimpleClientHttpRequestFactory timeouts(IntakeProperties.AiService settings) {
        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(Duration.ofSeconds(5));
        factory.setReadTimeout(settings.timeout() == null ? Duration.ofMinutes(10) : settings.timeout());
        return factory;
    }

    public IngestResponse ingest(IngestRequest request) {
        return call(() -> http.post().uri("/ai/v1/ingest").body(request).retrieve().body(IngestResponse.class));
    }

    public void deleteWorkspace(String repoKey) {
        call(() -> http.delete().uri("/ai/v1/workspaces/{key}", repoKey).retrieve().toBodilessEntity());
    }

    public ClaimCheckResponse claimCheck(ClaimCheckRequest request) {
        return call(() -> http.post().uri("/ai/v1/claimcheck").body(request).retrieve()
                .body(ClaimCheckResponse.class));
    }

    public NormalizeResponse normalize(NormalizeRequest request) {
        return call(() -> http.post().uri("/ai/v1/normalize-claim").body(request).retrieve()
                .body(NormalizeResponse.class));
    }

    public ExplainResponse explain(ExplainRequest request) {
        return call(() -> http.post().uri("/ai/v1/explain").body(request).retrieve().body(ExplainResponse.class));
    }

    public AiDtos.QuestionsResponse vivaQuestions(AiDtos.QuestionsRequest request) {
        return call(() -> http.post().uri("/ai/v1/viva/questions").body(request).retrieve()
                .body(AiDtos.QuestionsResponse.class));
    }

    public AiDtos.GradeResponse grade(AiDtos.GradeRequest request) {
        return call(() -> http.post().uri("/ai/v1/viva/grade").body(request).retrieve()
                .body(AiDtos.GradeResponse.class));
    }

    public AiDtos.TaskResponse modifyTask(AiDtos.TaskRequest request) {
        return call(() -> http.post().uri("/ai/v1/modify/task").body(request).retrieve()
                .body(AiDtos.TaskResponse.class));
    }

    public AiDtos.RunResponse modifyRun(AiDtos.RunRequest request) {
        return call(() -> http.post().uri("/ai/v1/modify/run").body(request).retrieve()
                .body(AiDtos.RunResponse.class));
    }

    public AiDtos.ChallengeResponse challenge(AiDtos.ChallengeRequest request) {
        return call(() -> http.post().uri("/ai/v1/challenges/generate").body(request).retrieve()
                .body(AiDtos.ChallengeResponse.class));
    }

    public AiDtos.AttemptResponse challengeRun(AiDtos.AttemptRequest request) {
        return call(() -> http.post().uri("/ai/v1/challenges/run").body(request).retrieve()
                .body(AiDtos.AttemptResponse.class));
    }

    private <T> T call(Supplier<T> request) {
        try {
            return request.get();
        } catch (RestClientResponseException e) {
            throw translate(e.getStatusCode(), e.getResponseBodyAsString());
        } catch (ResourceAccessException e) {
            throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "ai-service-unavailable",
                    "Analysis service unavailable", "The analysis service did not respond. Try again in a minute.");
        }
    }

    private ApiException translate(HttpStatusCode status, String body) {
        String type = "ai-service-error";
        String detail = "The analysis service could not complete the request.";
        try {
            JsonNode problem = json.readTree(body);
            if (problem.hasNonNull("type")) {
                String uri = problem.get("type").asText();
                type = uri.substring(uri.lastIndexOf('/') + 1);
            }
            if (problem.hasNonNull("detail") && problem.get("detail").isTextual()) {
                detail = problem.get("detail").asText();
            }
        } catch (Exception ignored) {
            // not a problem document: keep the generic message
        }
        HttpStatus mapped = status.is4xxClientError() && status.value() != 401
                ? HttpStatus.valueOf(status.value()) : HttpStatus.BAD_GATEWAY;
        return new ApiException(mapped, type, "Analysis failed", detail);
    }
}
