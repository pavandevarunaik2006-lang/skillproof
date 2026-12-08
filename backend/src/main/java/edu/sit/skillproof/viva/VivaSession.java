package edu.sit.skillproof.viva;

import edu.sit.skillproof.common.BaseEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Table;
import java.time.Instant;

/**
 * One CodeViva for one claim (FR-CV-1..5). PRACTICE sessions are stored the same way but never
 * feed a verdict (FR-CV-5). LIVEPROOF arrives with badges in M4.
 */
@Entity
@Table(name = "viva_sessions")
public class VivaSession extends BaseEntity {

    public enum Mode { ASSESSED, PRACTICE, LIVEPROOF }

    public enum Status { PREPARING, READY, FINISHED, FAILED }

    @Column(name = "user_id", nullable = false)
    private long userId;

    @Column(name = "claim_id", nullable = false)
    private long claimId;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private Mode mode;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private Status status = Status.PREPARING;

    /** Varies the generated questions between sessions (FR-CV-1). */
    @Column(length = 32, columnDefinition = "CHAR(32)")
    private String seed;

    /** NFR-11: faculty can extend every timer in the session (D13). */
    @Column(name = "time_extension_s", nullable = false)
    private int timeExtensionS;

    @Column(name = "started_at", nullable = false)
    private Instant startedAt;

    @Column(name = "finished_at")
    private Instant finishedAt;

    @Column(name = "last_error", columnDefinition = "TEXT")
    private String lastError;

    protected VivaSession() {
        // for JPA
    }

    public VivaSession(long userId, long claimId, Mode mode, String seed, Instant startedAt) {
        this.userId = userId;
        this.claimId = claimId;
        this.mode = mode;
        this.seed = seed;
        this.startedAt = startedAt;
    }

    void ready() {
        status = Status.READY;
    }

    void failed(String message) {
        status = Status.FAILED;
        lastError = message;
    }

    void finish(Instant at) {
        status = Status.FINISHED;
        finishedAt = at;
    }

    /** NFR-11 / D13: faculty can give a student more time on every question of this viva. */
    public void extendTime(int extraSeconds) {
        timeExtensionS += extraSeconds;
    }

    public long getUserId() {
        return userId;
    }

    public long getClaimId() {
        return claimId;
    }

    public Mode getMode() {
        return mode;
    }

    public Status getStatus() {
        return status;
    }

    public String getSeed() {
        return seed;
    }

    public int getTimeExtensionS() {
        return timeExtensionS;
    }

    public Instant getStartedAt() {
        return startedAt;
    }

    public Instant getFinishedAt() {
        return finishedAt;
    }

    public String getLastError() {
        return lastError;
    }
}
