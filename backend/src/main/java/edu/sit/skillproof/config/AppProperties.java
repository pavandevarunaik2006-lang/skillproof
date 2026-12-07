package edu.sit.skillproof.config;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.util.List;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.validation.annotation.Validated;

/**
 * Settings under the "skillproof" prefix. Every secret comes from an environment variable;
 * see application.yml and .env.example.
 */
@Validated
@ConfigurationProperties(prefix = "skillproof")
public record AppProperties(Jwt jwt, Admin admin, Consent consent, Cors cors) {

    public record Jwt(
            @NotBlank @Size(min = 32, message = "JWT_SECRET must be at least 32 characters") String secret,
            long ttlMinutes,
            String issuer) {
    }

    /** Seeded admin account (D4). Left blank, no admin is created. */
    public record Admin(String email, String password, String name) {
    }

    /** Current consent text version (FR-AC-2). Students must re-consent when it changes. */
    public record Consent(@NotBlank String version, @NotBlank String scope) {
    }

    public record Cors(List<String> allowedOrigins) {
    }
}
