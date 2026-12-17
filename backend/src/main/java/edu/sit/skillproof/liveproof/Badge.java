package edu.sit.skillproof.liveproof;

import edu.sit.skillproof.common.BaseEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Table;

import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.time.Instant;

/**
 * A public LiveProof badge for one Supported verdict (FR-LP-1). The student creates it and can
 * delete it; the page shows no code and no file paths (NFR-2), and the holder name only if the
 * student typed one.
 */
@Entity
@Table(name = "badges")
public class Badge extends BaseEntity {

    public enum Status { ACTIVE, RE_VERIFIED, NOT_RE_VERIFIED, DECLINED }

    @Column(name = "verdict_id", nullable = false)
    private long verdictId;

    @Column(name = "public_slug", nullable = false, length = 64)
    private String publicSlug;

    @Column(name = "holder_name", length = 120)
    private String holderName;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private Status status;

    @Column(name = "last_verified_at")
    private Instant lastVerifiedAt;

    /** Unused: the Open Badges credential is built on request from the verdict (FR-OB-1). */
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "ob3_json")
    private String ob3Json;

    protected Badge() {
        // for JPA
    }

    public Badge(long verdictId, String publicSlug, String holderName, Instant verifiedAt) {
        this.verdictId = verdictId;
        this.publicSlug = publicSlug;
        this.holderName = holderName;
        this.status = Status.ACTIVE;
        this.lastVerifiedAt = verifiedAt;
    }

    /** The outcome of a re-check; a re-verification also moves the verification date. */
    public void recheckOutcome(Status outcome, Instant at) {
        this.status = outcome;
        if (outcome == Status.RE_VERIFIED) {
            this.lastVerifiedAt = at;
        }
    }

    public long getVerdictId() {
        return verdictId;
    }

    public String getPublicSlug() {
        return publicSlug;
    }

    public String getHolderName() {
        return holderName;
    }

    public Status getStatus() {
        return status;
    }

    public Instant getLastVerifiedAt() {
        return lastVerifiedAt;
    }
}
