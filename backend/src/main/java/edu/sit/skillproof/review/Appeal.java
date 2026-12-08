package edu.sit.skillproof.review;

import edu.sit.skillproof.common.BaseEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Table;
import java.time.Instant;

/** A student's request for review (FR-EC-4). Resolved by a faculty review (FR-FR-2). */
@Entity
@Table(name = "appeals")
public class Appeal extends BaseEntity {

    public enum Status { OPEN, RESOLVED }

    @Column(name = "verdict_id", nullable = false)
    private long verdictId;

    @Column(name = "user_id", nullable = false)
    private long userId;

    @Column(nullable = false, columnDefinition = "TEXT")
    private String reason;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private Status status = Status.OPEN;

    @Column(name = "review_id")
    private Long reviewId;

    @Column(name = "resolved_at")
    private Instant resolvedAt;

    protected Appeal() {
        // for JPA
    }

    public Appeal(long verdictId, long userId, String reason) {
        this.verdictId = verdictId;
        this.userId = userId;
        this.reason = reason;
    }

    /** A newer verdict replaced the appealed one: the request still stands, against the new verdict (D42). */
    public void moveTo(long newVerdictId) {
        this.verdictId = newVerdictId;
    }

    public void resolve(long reviewId, Instant at) {
        this.status = Status.RESOLVED;
        this.reviewId = reviewId;
        this.resolvedAt = at;
    }

    public long getVerdictId() {
        return verdictId;
    }

    public long getUserId() {
        return userId;
    }

    public String getReason() {
        return reason;
    }

    public Status getStatus() {
        return status;
    }

    public Long getReviewId() {
        return reviewId;
    }

    public Instant getResolvedAt() {
        return resolvedAt;
    }
}
