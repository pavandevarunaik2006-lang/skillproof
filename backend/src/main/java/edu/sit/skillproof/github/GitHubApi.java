package edu.sit.skillproof.github;

import java.util.List;

/** The few GitHub calls SkillProof makes, all with a student's read-only user token (D3, D27). */
public interface GitHubApi {

    /** Tokens from the OAuth code or refresh exchange. Expiry fields are seconds; null when tokens do not expire. */
    record TokenGrant(String accessToken, Long expiresInSeconds, String refreshToken, Long refreshExpiresInSeconds) {
    }

    record GitHubUser(long id, String login) {
    }

    record GitHubRepo(long id, String fullName, String defaultBranch, int sizeKb, boolean isPrivate,
                      String htmlUrl) {
    }

    TokenGrant exchangeCode(String code);

    TokenGrant refresh(String refreshToken);

    GitHubUser currentUser(String accessToken);

    /** Verified email addresses, used only to recognise the student's own commits (FR-EV-4). */
    List<String> verifiedEmails(String accessToken);

    /** Repositories the student granted the app access to, across their installations. */
    List<GitHubRepo> accessibleRepos(String accessToken);

    // Anonymous calls for public repositories (D58). GitHub allows 60 of these per hour per server.

    /** A public repository's metadata; throws a 404 problem if it does not exist or is not public. */
    GitHubRepo publicRepo(String owner, String name);

    /** A public GitHub account, to build its noreply commit addresses. */
    GitHubUser publicUser(String login);

    /** Author emails on the latest commits GitHub attributes to {@code login} in a public repository. */
    List<String> publicCommitEmails(String owner, String name, String login);
}
