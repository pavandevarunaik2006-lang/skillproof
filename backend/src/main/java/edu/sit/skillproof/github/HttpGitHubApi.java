package edu.sit.skillproof.github;

import com.fasterxml.jackson.databind.JsonNode;
import edu.sit.skillproof.common.ApiExceptionHandler.ApiException;
import edu.sit.skillproof.config.IntakeProperties;
import java.util.ArrayList;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.util.MultiValueMap;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;

/** GitHub REST calls with RestClient. Tokens are only ever sent in the Authorization header. */
@Component
public class HttpGitHubApi implements GitHubApi {

    private static final int PAGE_SIZE = 100;
    private static final int MAX_PAGES = 5;

    private final RestClient api;
    private final RestClient web;
    private final IntakeProperties.GitHub settings;

    public HttpGitHubApi(IntakeProperties properties, RestClient.Builder builder) {
        this.settings = properties.github();
        this.api = builder.clone().baseUrl(settings.apiUrl())
                .defaultHeader("Accept", "application/vnd.github+json")
                .defaultHeader("X-GitHub-Api-Version", "2022-11-28")
                .build();
        this.web = builder.clone().baseUrl(settings.webUrl()).build();
    }

    @Override
    public TokenGrant exchangeCode(String code) {
        return tokenRequest("code", code);
    }

    @Override
    public TokenGrant refresh(String refreshToken) {
        return tokenRequest("refresh_token", refreshToken);
    }

    private TokenGrant tokenRequest(String grantField, String value) {
        MultiValueMap<String, String> form = new LinkedMultiValueMap<>();
        form.add("client_id", settings.clientId());
        form.add("client_secret", settings.clientSecret());
        form.add(grantField, value);
        if (grantField.equals("refresh_token")) {
            form.add("grant_type", "refresh_token");
        }
        JsonNode body = call(() -> web.post().uri("/login/oauth/access_token")
                .contentType(MediaType.APPLICATION_FORM_URLENCODED)
                .accept(MediaType.APPLICATION_JSON)
                .body(form)
                .retrieve().body(JsonNode.class));
        // GitHub answers 200 with an "error" field for a bad or expired code.
        if (body == null || body.hasNonNull("error") || !body.hasNonNull("access_token")) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "github-authorization-failed", "GitHub sign-in failed",
                    "GitHub did not accept the sign-in code. Start the GitHub connection again.");
        }
        return new TokenGrant(body.get("access_token").asText(), longOrNull(body, "expires_in"),
                textOrNull(body, "refresh_token"), longOrNull(body, "refresh_token_expires_in"));
    }

    @Override
    public GitHubUser currentUser(String accessToken) {
        JsonNode user = call(() -> api.get().uri("/user").header("Authorization", "Bearer " + accessToken)
                .retrieve().body(JsonNode.class));
        return new GitHubUser(user.get("id").asLong(), user.get("login").asText());
    }

    @Override
    public List<String> verifiedEmails(String accessToken) {
        try {
            JsonNode emails = api.get().uri("/user/emails").header("Authorization", "Bearer " + accessToken)
                    .retrieve().body(JsonNode.class);
            List<String> verified = new ArrayList<>();
            if (emails != null) {
                emails.forEach(e -> {
                    if (e.path("verified").asBoolean(false) && e.hasNonNull("email")) {
                        verified.add(e.get("email").asText());
                    }
                });
            }
            return verified;
        } catch (HttpClientErrorException e) {
            return List.of(); // the app was not granted the email permission: noreply addresses still work
        }
    }

    @Override
    public List<GitHubRepo> accessibleRepos(String accessToken) {
        List<GitHubRepo> repos = new ArrayList<>();
        JsonNode installations = call(() -> api.get().uri("/user/installations?per_page={n}", PAGE_SIZE)
                .header("Authorization", "Bearer " + accessToken).retrieve().body(JsonNode.class));
        for (JsonNode installation : installations.path("installations")) {
            long installationId = installation.get("id").asLong();
            for (int page = 1; page <= MAX_PAGES; page++) {
                int current = page;
                JsonNode body = call(() -> api.get()
                        .uri("/user/installations/{id}/repositories?per_page={n}&page={p}", installationId,
                                PAGE_SIZE, current)
                        .header("Authorization", "Bearer " + accessToken).retrieve().body(JsonNode.class));
                JsonNode list = body.path("repositories");
                list.forEach(r -> repos.add(new GitHubRepo(r.get("id").asLong(), r.get("full_name").asText(),
                        r.path("default_branch").asText("main"), r.path("size").asInt(0),
                        r.path("private").asBoolean(false), r.path("html_url").asText(""))));
                if (list.size() < PAGE_SIZE) {
                    break;
                }
            }
        }
        return repos;
    }

    private <T> T call(java.util.function.Supplier<T> request) {
        try {
            return request.get();
        } catch (HttpClientErrorException.Unauthorized e) {
            throw new ApiException(HttpStatus.CONFLICT, "github-reconnect", "Reconnect GitHub",
                    "GitHub no longer accepts the saved authorisation. Connect GitHub again.");
        } catch (RestClientResponseException | ResourceAccessException e) {
            throw new ApiException(HttpStatus.BAD_GATEWAY, "github-unavailable", "GitHub unavailable",
                    "GitHub did not answer as expected. Try again in a minute.");
        }
    }

    private static Long longOrNull(JsonNode node, String field) {
        return node.hasNonNull(field) ? node.get(field).asLong() : null;
    }

    private static String textOrNull(JsonNode node, String field) {
        return node.hasNonNull(field) ? node.get(field).asText() : null;
    }
}
