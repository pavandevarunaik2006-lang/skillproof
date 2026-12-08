package edu.sit.skillproof.intake;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.Base64;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

/** NFR-3: GitHub tokens are encrypted at rest with AES-GCM. */
class TokenCipherTest {

    final TokenCipher cipher = new TokenCipher(TestIntake.KEY);

    @Test
    void roundTrips() {
        String stored = cipher.encrypt("ghu_secret-token");

        assertThat(stored).startsWith("v1:").doesNotContain("ghu_secret-token");
        assertThat(cipher.decrypt(stored)).isEqualTo("ghu_secret-token");
    }

    @Test
    void sameTokenEncryptsDifferentlyEachTime() {
        assertThat(cipher.encrypt("same")).isNotEqualTo(cipher.encrypt("same"));
    }

    @Test
    void tamperedCiphertextIsRejected() {
        byte[] raw = Base64.getDecoder().decode(cipher.encrypt("token").substring(3));
        raw[raw.length - 1] ^= 1;

        assertThatThrownBy(() -> cipher.decrypt("v1:" + Base64.getEncoder().encodeToString(raw)))
                .isInstanceOf(IllegalStateException.class);
    }

    @Test
    void aDifferentKeyCannotDecrypt() {
        TokenCipher other = new TokenCipher(Base64.getEncoder().encodeToString(new byte[32]));

        assertThatThrownBy(() -> other.decrypt(cipher.encrypt("token"))).isInstanceOf(IllegalStateException.class);
    }

    @ParameterizedTest
    @ValueSource(strings = {"c2hvcnQ=", "not base64!!", ""})
    void badKeysFailAtStartup(String key) {
        assertThatThrownBy(() -> new TokenCipher(key)).isInstanceOf(IllegalStateException.class);
    }

    @Test
    void unknownFormatIsRejected() {
        assertThatThrownBy(() -> cipher.decrypt("plain-token")).isInstanceOf(IllegalArgumentException.class);
    }
}
