package edu.sit.skillproof.github;

import edu.sit.skillproof.common.BaseEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import java.time.Instant;

/** A student's GitHub App authorisation (FR-EV-1). Token columns hold ciphertext only (NFR-3). */
@Entity
@Table(name = "github_connections")
public class GitHubConnection extends BaseEntity {

    @Column(name = "user_id", nullable = false, unique = true)
    private long userId;

    @Column(name = "github_user_id", nullable = false)
    private long githubUserId;

    @Column(name = "github_login", nullable = false, length = 100)
    private String githubLogin;

    @Column(name = "access_token_enc", nullable = false, columnDefinition = "TEXT")
    private String accessTokenEnc;

    @Column(name = "access_token_expires_at")
    private Instant accessTokenExpiresAt;

    @Column(name = "refresh_token_enc", columnDefinition = "TEXT")
    private String refreshTokenEnc;

    @Column(name = "refresh_token_expires_at")
    private Instant refreshTokenExpiresAt;

    protected GitHubConnection() {
        // for JPA
    }

    public GitHubConnection(long userId) {
        this.userId = userId;
    }

    void update(long githubUserId, String githubLogin) {
        this.githubUserId = githubUserId;
        this.githubLogin = githubLogin;
    }

    void storeTokens(String accessTokenEnc, Instant accessExpiresAt, String refreshTokenEnc, Instant refreshExpiresAt) {
        this.accessTokenEnc = accessTokenEnc;
        this.accessTokenExpiresAt = accessExpiresAt;
        this.refreshTokenEnc = refreshTokenEnc;
        this.refreshTokenExpiresAt = refreshExpiresAt;
    }

    public long getUserId() {
        return userId;
    }

    public long getGithubUserId() {
        return githubUserId;
    }

    public String getGithubLogin() {
        return githubLogin;
    }

    public String getAccessTokenEnc() {
        return accessTokenEnc;
    }

    public Instant getAccessTokenExpiresAt() {
        return accessTokenExpiresAt;
    }

    public String getRefreshTokenEnc() {
        return refreshTokenEnc;
    }

    public Instant getRefreshTokenExpiresAt() {
        return refreshTokenExpiresAt;
    }
}
