package edu.sit.skillproof.review;

import edu.sit.skillproof.common.BaseEntity;
import edu.sit.skillproof.scoring.ScoringResult;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Table;

/**
 * A faculty decision on a verdict (FR-FR-2). Stored beside the system verdict, never in place of it,
 * so both can be compared in the evaluation.
 */
@Entity
@Table(name = "reviews")
public class Review extends BaseEntity {

    public enum Action { CONFIRM, OVERRIDE }

    @Column(name = "verdict_id", nullable = false)
    private long verdictId;

    @Column(name = "reviewer_id", nullable = false)
    private long reviewerId;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private Action action;

    @Enumerated(EnumType.STRING)
    @Column(name = "new_state", nullable = false, length = 16)
    private ScoringResult.State newState;

    @Column(nullable = false, columnDefinition = "TEXT")
    private String note;

    protected Review() {
        // for JPA
    }

    public Review(long verdictId, long reviewerId, Action action, ScoringResult.State newState, String note) {
        this.verdictId = verdictId;
        this.reviewerId = reviewerId;
        this.action = action;
        this.newState = newState;
        this.note = note;
    }

    public long getVerdictId() {
        return verdictId;
    }

    public long getReviewerId() {
        return reviewerId;
    }

    public Action getAction() {
        return action;
    }

    public ScoringResult.State getNewState() {
        return newState;
    }

    public String getNote() {
        return note;
    }
}
