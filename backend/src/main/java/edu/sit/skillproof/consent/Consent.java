package edu.sit.skillproof.consent;

import edu.sit.skillproof.common.BaseEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import java.time.Instant;

/** One grant of consent, kept even after revocation so the history stays visible (NFR-1). */
@Entity
@Table(name = "consents")
public class Consent extends BaseEntity {

    @Column(name = "user_id", nullable = false)
    private Long userId;

    @Column(nullable = false, length = 32)
    private String version;

    @Column(nullable = false)
    private String scope;

    @Column(name = "granted_at", nullable = false)
    private Instant grantedAt;

    @Column(name = "revoked_at")
    private Instant revokedAt;

    protected Consent() {
        // for JPA
    }

    public Consent(Long userId, String version, String scope, Instant grantedAt) {
        this.userId = userId;
        this.version = version;
        this.scope = scope;
        this.grantedAt = grantedAt;
    }

    public boolean isActiveFor(String currentVersion) {
        return revokedAt == null && version.equals(currentVersion);
    }

    public void revoke(Instant at) {
        this.revokedAt = at;
    }

    public Long getUserId() {
        return userId;
    }

    public String getVersion() {
        return version;
    }

    public String getScope() {
        return scope;
    }

    public Instant getGrantedAt() {
        return grantedAt;
    }

    public Instant getRevokedAt() {
        return revokedAt;
    }
}
