package edu.sit.skillproof.security;

import org.springframework.security.oauth2.jwt.Jwt;

/** Reads the signed-in user's ID from a verified JWT. */
public final class CurrentUser {

    private CurrentUser() {
    }

    public static long id(Jwt jwt) {
        return Long.parseLong(jwt.getSubject());
    }
}
