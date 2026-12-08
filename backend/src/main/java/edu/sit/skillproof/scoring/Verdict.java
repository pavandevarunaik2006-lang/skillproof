package edu.sit.skillproof.scoring;

import edu.sit.skillproof.common.BaseEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.time.Instant;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

/**
 * One computed verdict (FR-EC-1). Rows are only added, never changed: a new row is written when the
 * inputs hash changes, so every past verdict stays available for evaluation (FR-FR-2, NFR-7).
 * {@code reasons} and {@code observations} are JSON written by {@link VerdictService}.
 */
@Entity
@Table(name = "verdicts")
public class Verdict extends BaseEntity {

    @Column(name = "claim_id", nullable = false)
    private long claimId;

    @Column(name = "session_id")
    private Long sessionId;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private ScoringResult.State state;

    @Column(name = "point_estimate", nullable = false, precision = 6, scale = 5)
    private BigDecimal pointEstimate;

    @Column(name = "ci_low", nullable = false, precision = 6, scale = 5)
    private BigDecimal ciLow;

    @Column(name = "ci_high", nullable = false, precision = 6, scale = 5)
    private BigDecimal ciHigh;

    @Column(nullable = false, precision = 3, scale = 2)
    private BigDecimal threshold;

    @JdbcTypeCode(SqlTypes.TINYINT)
    @Column(name = "ladder_level", nullable = false)
    private int ladderLevel;

    @Column(name = "needs_review", nullable = false)
    private boolean needsReview;

    @JdbcTypeCode(SqlTypes.JSON)
    private String reasons;

    @JdbcTypeCode(SqlTypes.JSON)
    private String observations;

    @Column(name = "inputs_hash", nullable = false, length = 64, columnDefinition = "CHAR(64)")
    private String inputsHash;

    @Column(name = "rules_version", nullable = false, length = 32)
    private String rulesVersion;

    @Column(name = "computed_at", nullable = false)
    private Instant computedAt;

    protected Verdict() {
        // for JPA
    }

    public Verdict(long claimId, Long sessionId, ScoringResult result, String reasonsJson, String observationsJson,
                   String rulesVersion, Instant computedAt) {
        this.claimId = claimId;
        this.sessionId = sessionId;
        this.state = result.state();
        this.pointEstimate = result.pointEstimate();
        this.ciLow = result.ciLow();
        this.ciHigh = result.ciHigh();
        this.threshold = result.threshold();
        this.ladderLevel = result.ladderLevel();
        this.needsReview = result.needsReview();
        this.reasons = reasonsJson;
        this.observations = observationsJson;
        this.inputsHash = result.inputsHash();
        this.rulesVersion = rulesVersion;
        this.computedAt = computedAt;
    }

    public long getClaimId() {
        return claimId;
    }

    public Long getSessionId() {
        return sessionId;
    }

    public ScoringResult.State getState() {
        return state;
    }

    public BigDecimal getPointEstimate() {
        return pointEstimate;
    }

    public BigDecimal getCiLow() {
        return ciLow;
    }

    public BigDecimal getCiHigh() {
        return ciHigh;
    }

    public BigDecimal getThreshold() {
        return threshold;
    }

    public int getLadderLevel() {
        return ladderLevel;
    }

    public boolean isNeedsReview() {
        return needsReview;
    }

    public String getReasons() {
        return reasons;
    }

    public String getObservations() {
        return observations;
    }

    public String getInputsHash() {
        return inputsHash;
    }

    public String getRulesVersion() {
        return rulesVersion;
    }

    public Instant getComputedAt() {
        return computedAt;
    }
}
