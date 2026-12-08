package edu.sit.skillproof.github;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

/** The OAuth state binds a GitHub callback to one student for ten minutes. */
class OAuthStateTest {

    static final Instant NOW = Instant.parse("2026-12-08T10:00:00Z");
    final OAuthState states = new OAuthState("secret-for-tests", Clock.fixed(NOW, ZoneOffset.UTC));

    @Test
    void validForTheUserWhoStartedIt() {
        assertThat(states.verify(states.issue(7), 7)).isTrue();
    }

    @Test
    void notValidForAnotherUser() {
        assertThat(states.verify(states.issue(7), 8)).isFalse();
    }

    @Test
    void expiresAfterTenMinutes() {
        String state = states.issue(7);
        OAuthState later = new OAuthState("secret-for-tests",
                Clock.fixed(NOW.plus(OAuthState.LIFETIME).plusSeconds(1), ZoneOffset.UTC));

        assertThat(later.verify(state, 7)).isFalse();
    }

    @Test
    void anotherServersStateIsRejected() {
        OAuthState other = new OAuthState("different-secret", Clock.fixed(NOW, ZoneOffset.UTC));

        assertThat(states.verify(other.issue(7), 7)).isFalse();
    }

    @Test
    void editedStateIsRejected() {
        String state = states.issue(7);
        String forged = java.util.Base64.getUrlEncoder().withoutPadding()
                .encodeToString("8:9999999999:x".getBytes()) + state.substring(state.indexOf('.'));

        assertThat(states.verify(forged, 8)).isFalse();
    }

    @ParameterizedTest
    @ValueSource(strings = {"", ".", "abc", "abc.def", "!!.!!"})
    void garbageIsRejected(String state) {
        assertThat(states.verify(state, 7)).isFalse();
    }

    @Test
    void nullIsRejected() {
        assertThat(states.verify(null, 7)).isFalse();
    }
}
