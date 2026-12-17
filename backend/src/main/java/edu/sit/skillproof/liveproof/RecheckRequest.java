package edu.sit.skillproof.liveproof;

import edu.sit.skillproof.common.BaseEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Table;

import java.time.Instant;

/**
 * A verifier's request to re-check a badge (FR-LP-2, D51). Nothing happens until the student
 * accepts; the requester's email is kept only to show who asked and is removed 30 days after
 * the request closes.
 */
@Entity
@Table(name = "recheck_requests")
public class RecheckRequest extends BaseEntity {

    public enum Status { PENDING, ACCEPTED, DECLINED, COMPLETED }

    public enum Result { RE_VERIFIED, NOT_RE_VERIFIED, DECLINED, EXPIRED }

    @Column(name = "badge_id", nullable = false)
    private long badgeId;

    @Column(name = "requester_email", length = 254)
    private String requesterEmail;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private Status status;

    @Enumerated(EnumType.STRING)
    @Column(length = 20)
    private Result result;

    @Column(name = "viva_session_id")
    private Long vivaSessionId;

    @Column(name = "closed_at")
    private Instant closedAt;

    protected RecheckRequest() {
        // for JPA
    }

    public RecheckRequest(long badgeId, String requesterEmail) {
        this.badgeId = badgeId;
        this.requesterEmail = requesterEmail;
        this.status = Status.PENDING;
    }

    public void accepted(long sessionId) {
        this.status = Status.ACCEPTED;
        this.vivaSessionId = sessionId;
    }

    public void declined(Result why, Instant at) {
        this.status = Status.DECLINED;
        this.result = why;
        this.closedAt = at;
    }

    public void completed(Result outcome, Instant at) {
        this.status = Status.COMPLETED;
        this.result = outcome;
        this.closedAt = at;
    }

    public void forgetRequester() {
        this.requesterEmail = null;
    }

    public boolean isOpen() {
        return status == Status.PENDING || status == Status.ACCEPTED;
    }

    public long getBadgeId() {
        return badgeId;
    }

    public String getRequesterEmail() {
        return requesterEmail;
    }

    public Status getStatus() {
        return status;
    }

    public Result getResult() {
        return result;
    }

    public Long getVivaSessionId() {
        return vivaSessionId;
    }

    public Instant getClosedAt() {
        return closedAt;
    }
}
