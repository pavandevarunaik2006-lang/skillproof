package edu.sit.skillproof.taskbridge;

import edu.sit.skillproof.common.BaseEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Table;

/** A student's practice attempt at a challenge. Practice only: never an input to a verdict. */
@Entity
@Table(name = "challenge_attempts")
public class ChallengeAttempt extends BaseEntity {

    public enum Status { RUNNING, DONE }

    @Column(name = "challenge_id", nullable = false)
    private long challengeId;

    @Column(name = "user_id", nullable = false)
    private long userId;

    @Column(nullable = false, columnDefinition = "MEDIUMTEXT")
    private String content;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private Status status;

    @Column(name = "run_status", length = 16)
    private String runStatus;

    private Boolean passed;

    @Column(columnDefinition = "TEXT")
    private String output;

    protected ChallengeAttempt() {
        // for JPA
    }

    public ChallengeAttempt(long challengeId, long userId, String content) {
        this.challengeId = challengeId;
        this.userId = userId;
        this.content = content;
        this.status = Status.RUNNING;
    }

    public void done(String runStatus, boolean passed, String output) {
        this.status = Status.DONE;
        this.runStatus = runStatus;
        this.passed = passed;
        this.output = output;
    }

    public long getChallengeId() {
        return challengeId;
    }

    public long getUserId() {
        return userId;
    }

    public String getContent() {
        return content;
    }

    public Status getStatus() {
        return status;
    }

    public String getRunStatus() {
        return runStatus;
    }

    public Boolean getPassed() {
        return passed;
    }

    public String getOutput() {
        return output;
    }
}
