package edu.sit.skillproof;

import static org.assertj.core.api.Assertions.assertThat;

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

/** End-to-end over HTTP against MySQL: FR-AC-1 (register, login, roles) and FR-AC-2 (consent). */
class AuthAndConsentFlowTest extends MySqlContainerTest {

    @Autowired
    TestRestTemplate http;

    @Autowired
    JdbcTemplate jdbc;

    @Test
    @SuppressWarnings("unchecked")
    void studentRegistersLogsInAndGrantsConsent() {
        ResponseEntity<Map> registered = http.postForEntity("/api/v1/auth/register", Map.of(
                "email", "flow@student.test", "password", "correct-horse-1", "name", "Flow Student"), Map.class);
        assertThat(registered.getStatusCode()).isEqualTo(HttpStatus.CREATED);

        ResponseEntity<Map> login = http.postForEntity("/api/v1/auth/login", Map.of(
                "email", "flow@student.test", "password", "correct-horse-1"), Map.class);
        assertThat(login.getStatusCode()).isEqualTo(HttpStatus.OK);
        String token = (String) login.getBody().get("accessToken");

        Map<String, Object> me = get("/api/v1/me", token).getBody();
        assertThat(me.get("consentGranted")).isEqualTo(false);
        assertThat((Map<String, Object>) me.get("user")).containsEntry("role", "STUDENT");

        String version = (String) get("/api/v1/consents/current", token).getBody().get("version");
        ResponseEntity<Map> granted = http.exchange("/api/v1/consents", HttpMethod.POST,
                new HttpEntity<>(Map.of("version", version), bearer(token)), Map.class);
        assertThat(granted.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        assertThat(get("/api/v1/me", token).getBody().get("consentGranted")).isEqualTo(true);

        ResponseEntity<Map> forbidden = http.exchange("/api/v1/admin/users", HttpMethod.POST,
                new HttpEntity<>(Map.of("email", "x@y.test", "password", "correct-horse-1",
                        "name", "X", "role", "FACULTY"), bearer(token)), Map.class);
        assertThat(forbidden.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);

        Integer auditRows = jdbc.queryForObject(
                "SELECT COUNT(*) FROM audit_log WHERE action IN ('REGISTER', 'GRANT')", Integer.class);
        assertThat(auditRows).isGreaterThanOrEqualTo(2);
        Integer leakedEmails = jdbc.queryForObject(
                "SELECT COUNT(*) FROM audit_log WHERE new_value_json LIKE '%flow@student.test%'", Integer.class);
        assertThat(leakedEmails).isZero();
    }

    @Test
    void seededAdminCreatesFacultyAccount() {
        ResponseEntity<Map> login = http.postForEntity("/api/v1/auth/login", Map.of(
                "email", "admin@skillproof.test", "password", "admin-password-123"), Map.class);
        assertThat(login.getStatusCode()).isEqualTo(HttpStatus.OK);
        String token = (String) login.getBody().get("accessToken");

        ResponseEntity<Map> created = http.exchange("/api/v1/admin/users", HttpMethod.POST,
                new HttpEntity<>(Map.of("email", "prof@faculty.test", "password", "correct-horse-1",
                        "name", "Prof", "role", "FACULTY"), bearer(token)), Map.class);

        assertThat(created.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        assertThat(created.getBody()).containsEntry("role", "FACULTY");
    }

    @Test
    void healthReportsDatabaseUp() {
        ResponseEntity<Map> health = http.getForEntity("/api/v1/health", Map.class);

        assertThat(health.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(health.getBody()).containsEntry("database", "UP");
    }

    private ResponseEntity<Map> get(String path, String token) {
        return http.exchange(path, HttpMethod.GET, new HttpEntity<>(bearer(token)), Map.class);
    }

    private static HttpHeaders bearer(String token) {
        HttpHeaders headers = new HttpHeaders();
        headers.setBearerAuth(token);
        return headers;
    }
}
