package edu.sit.skillproof.intake;

import edu.sit.skillproof.config.IntakeProperties;
import java.time.Duration;

/** IntakeProperties for unit tests. */
public final class TestIntake {

    public static final String KEY = "dGVzdC1rZXktdGVzdC1rZXktdGVzdC1rZXktMTIzNDU=";

    private TestIntake() {
    }

    public static IntakeProperties properties(String apiUrl, String webUrl, String aiUrl) {
        return new IntakeProperties(
                new IntakeProperties.GitHub("client-id", "client-secret", "skillproof-test", apiUrl, webUrl),
                new IntakeProperties.AiService(aiUrl, "test-ai-service-token-123", Duration.ofSeconds(30)),
                new IntakeProperties.Crypto(KEY),
                new IntakeProperties.Limits(50, 10, 100, 3));
    }

    public static IntakeProperties properties() {
        return properties("https://api.github.test", "https://github.test", "http://ai.test");
    }

    public static IntakeProperties unconfiguredGitHub() {
        IntakeProperties p = properties();
        return new IntakeProperties(new IntakeProperties.GitHub("", "", "", "https://api.github.test",
                "https://github.test"), p.aiService(), p.crypto(), p.limits());
    }
}
