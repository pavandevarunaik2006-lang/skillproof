package edu.sit.skillproof;

import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.test.context.TestPropertySource;
import org.testcontainers.DockerClientFactory;
import org.testcontainers.containers.MySQLContainer;
import org.testcontainers.junit.jupiter.Testcontainers;

/**
 * Base class for tests against a real MySQL 8 started by Testcontainers.
 * Skipped (not failed) on machines without Docker; CI always has Docker.
 *
 * <p>One container for the whole test run (the singleton pattern). With {@code @Container} on this
 * shared field, JUnit stopped the container after the first test class, while Spring kept reusing
 * its cached context that pointed at it, so every later class lost its database connection.
 * Testcontainers removes the container when the JVM exits.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@Testcontainers(disabledWithoutDocker = true)
@TestPropertySource(properties = {
        "skillproof.jwt.secret=test-secret-that-is-at-least-32-characters-long",
        "skillproof.admin.email=admin@skillproof.test",
        "skillproof.admin.password=admin-password-123",
        "skillproof.intake.crypto.token-key=dGVzdC1rZXktdGVzdC1rZXktdGVzdC1rZXktMTIzNDU=",
        "skillproof.intake.ai-service.token=test-ai-service-token-123"
})
public abstract class MySqlContainerTest {

    @ServiceConnection
    @SuppressWarnings("resource")
    static final MySQLContainer<?> MYSQL = new MySQLContainer<>("mysql:8.4")
            .withCommand("--log-bin-trust-function-creators=1");

    static {
        if (DockerClientFactory.instance().isDockerAvailable()) {
            MYSQL.start();
        }
    }
}
