package edu.sit.skillproof.job;

import edu.sit.skillproof.common.BaseEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Table;
import java.time.Instant;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

/** A background task the student can poll (D12): repo ingest, a ClaimCheck run, or CodeViva work. */
@Entity
@Table(name = "jobs")
public class Job extends BaseEntity {

    public enum Type { INGEST, CLAIMCHECK, VIVA_PREPARE, VIVA_GRADE, MODIFY_RUN, CHALLENGE_GENERATE, CHALLENGE_RUN }

    public enum Status { QUEUED, RUNNING, DONE, FAILED }

    @Column(name = "user_id", nullable = false)
    private long userId;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 32)
    private Type type;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private Status status = Status.QUEUED;

    @JdbcTypeCode(SqlTypes.JSON)
    private String payload;

    @JdbcTypeCode(SqlTypes.JSON)
    private String result;

    @Column(columnDefinition = "TEXT")
    private String error;

    @Column(name = "finished_at")
    private Instant finishedAt;

    protected Job() {
        // for JPA
    }

    public Job(long userId, Type type, String payload) {
        this.userId = userId;
        this.type = type;
        this.payload = payload;
    }

    void start() {
        status = Status.RUNNING;
    }

    void finish(String resultJson, Instant at) {
        status = Status.DONE;
        result = resultJson;
        finishedAt = at;
    }

    void fail(String message, Instant at) {
        status = Status.FAILED;
        error = message;
        finishedAt = at;
    }

    public long getUserId() {
        return userId;
    }

    public Type getType() {
        return type;
    }

    public Status getStatus() {
        return status;
    }

    public String getPayload() {
        return payload;
    }

    public String getResult() {
        return result;
    }

    public String getError() {
        return error;
    }

    public Instant getFinishedAt() {
        return finishedAt;
    }
}
