package edu.sit.skillproof.github;

import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;

/**
 * The OAuth "state" value: binds a GitHub callback to the student who started it and
 * expires after ten minutes, so a stolen or forged callback link cannot attach someone
 * else's GitHub account. Format: base64url(userId:expiry:nonce).base64url(HMAC-SHA256).
 */
final class OAuthState {

    static final Duration LIFETIME = Duration.ofMinutes(10);

    private final byte[] key;
    private final Clock clock;
    private final SecureRandom random = new SecureRandom();

    OAuthState(String secret, Clock clock) {
        this.key = ("github-oauth-state:" + secret).getBytes(StandardCharsets.UTF_8);
        this.clock = clock;
    }

    String issue(long userId) {
        byte[] nonce = new byte[16];
        random.nextBytes(nonce);
        long expiry = Instant.now(clock).plus(LIFETIME).getEpochSecond();
        String payload = userId + ":" + expiry + ":" + encode(nonce);
        String body = encode(payload.getBytes(StandardCharsets.UTF_8));
        return body + "." + encode(sign(body));
    }

    /** True when the state was issued by us, for this user, and has not expired. */
    boolean verify(String state, long userId) {
        if (state == null) {
            return false;
        }
        int dot = state.indexOf('.');
        if (dot < 1) {
            return false;
        }
        String body = state.substring(0, dot);
        byte[] signature;
        String payload;
        try {
            signature = Base64.getUrlDecoder().decode(state.substring(dot + 1));
            payload = new String(Base64.getUrlDecoder().decode(body), StandardCharsets.UTF_8);
        } catch (IllegalArgumentException e) {
            return false;
        }
        if (!MessageDigest.isEqual(signature, sign(body))) {
            return false;
        }
        String[] parts = payload.split(":");
        if (parts.length != 3) {
            return false;
        }
        try {
            return Long.parseLong(parts[0]) == userId && Long.parseLong(parts[1]) >= Instant.now(clock).getEpochSecond();
        } catch (NumberFormatException e) {
            return false;
        }
    }

    private byte[] sign(String body) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(key, "HmacSHA256"));
            return mac.doFinal(body.getBytes(StandardCharsets.UTF_8));
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException(e);
        }
    }

    private static String encode(byte[] bytes) {
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }
}
