package edu.sit.skillproof.security;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import edu.sit.skillproof.config.AppProperties;
import edu.sit.skillproof.user.Role;
import edu.sit.skillproof.user.User;
import java.lang.reflect.Field;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtException;

class TokenServiceTest {

    static final String SECRET = "test-secret-that-is-at-least-32-characters-long";

    final SecurityConfig config = new SecurityConfig();

    AppProperties properties(String secret) {
        return new AppProperties(new AppProperties.Jwt(secret, 60, "skillproof"), null, null,
                new AppProperties.Cors(List.of()));
    }

    @Test
    void tokenCarriesUserIdAndRoleButNoPersonalData() throws Exception {
        AppProperties props = properties(SECRET);
        TokenService service = new TokenService(config.jwtEncoder(props), props, Clock.systemUTC());

        String token = service.issue(user(42L, Role.FACULTY));
        Jwt jwt = config.jwtDecoder(props).decode(token);

        assertThat(jwt.getSubject()).isEqualTo("42");
        assertThat(jwt.getClaimAsString("role")).isEqualTo("FACULTY");
        assertThat(jwt.getClaims()).doesNotContainKeys("email", "name", "usn");
        assertThat(CurrentUser.id(jwt)).isEqualTo(42L);
    }

    @Test
    void tokenSignedWithAnotherSecretIsRejected() throws Exception {
        AppProperties attacker = properties("another-secret-that-is-also-32-characters!!");
        String forged = new TokenService(config.jwtEncoder(attacker), attacker, Clock.systemUTC())
                .issue(user(1L, Role.ADMIN));

        assertThatThrownBy(() -> config.jwtDecoder(properties(SECRET)).decode(forged))
                .isInstanceOf(JwtException.class);
    }

    @Test
    void expiredTokenIsRejected() throws Exception {
        AppProperties props = properties(SECRET);
        Clock longAgo = Clock.fixed(Instant.parse("2020-01-01T00:00:00Z"), ZoneOffset.UTC);
        String old = new TokenService(config.jwtEncoder(props), props, longAgo).issue(user(1L, Role.STUDENT));

        assertThatThrownBy(() -> config.jwtDecoder(props).decode(old)).isInstanceOf(JwtException.class);
    }

    private static User user(long id, Role role) throws Exception {
        User user = new User("x@example.com", "hash", role, "X", null);
        Field idField = user.getClass().getSuperclass().getDeclaredField("id");
        idField.setAccessible(true);
        idField.set(user, id);
        return user;
    }
}
