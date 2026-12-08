package edu.sit.skillproof.config;

import jakarta.validation.constraints.NotBlank;
import java.time.Duration;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.validation.annotation.Validated;

/**
 * M1 settings: the GitHub App (D3), the internal AI service, token encryption (NFR-3) and
 * intake limits. Secrets come only from environment variables (see application.yml).
 */
@Validated
@ConfigurationProperties(prefix = "skillproof.intake")
public record IntakeProperties(GitHub github, AiService aiService, Crypto crypto, Limits limits) {

    /** A GitHub App with read-only Contents and Metadata permissions. Blank client ID = not configured. */
    public record GitHub(String clientId, String clientSecret, String appSlug, String apiUrl, String webUrl) {

        public boolean configured() {
            return clientId != null && !clientId.isBlank() && clientSecret != null && !clientSecret.isBlank()
                    && appSlug != null && !appSlug.isBlank();
        }
    }

    public record AiService(@NotBlank String url, @NotBlank String token, Duration timeout) {
    }

    /** Base64 of 32 random bytes; the AES-256-GCM key for GitHub tokens at rest. */
    public record Crypto(@NotBlank(message = "TOKEN_ENCRYPTION_KEY must be set") String tokenKey) {
    }

    public record Limits(int maxRepoMb, int maxUploadMb, int maxPdfPages, int maxSelectedRepos) {
    }
}
