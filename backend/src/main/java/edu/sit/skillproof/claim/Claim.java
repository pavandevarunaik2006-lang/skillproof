package edu.sit.skillproof.claim;

import edu.sit.skillproof.common.BaseEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Table;
import java.time.Instant;

/** A student's claim: a skill from the list plus a level (FR-CC-1). */
@Entity
@Table(name = "claims")
public class Claim extends BaseEntity {

    public enum Level { BEGINNER, INTERMEDIATE, ADVANCED }

    public enum Status { PENDING, ASSESSED, UNDER_REVIEW }

    @Column(name = "user_id", nullable = false)
    private long userId;

    @Column(name = "skill_id", nullable = false)
    private long skillId;

    @Enumerated(EnumType.STRING)
    @Column(name = "claimed_level", nullable = false, length = 16)
    private Level claimedLevel;

    @Column(name = "raw_text", nullable = false)
    private String rawText;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private Status status = Status.PENDING;

    @Column(columnDefinition = "TEXT")
    private String explanation;

    @Column(name = "explanation_fallback", nullable = false)
    private boolean explanationFallback;

    @Column(name = "analyzed_at")
    private Instant analyzedAt;

    protected Claim() {
        // for JPA
    }

    public Claim(long userId, long skillId, Level claimedLevel, String rawText) {
        this.userId = userId;
        this.skillId = skillId;
        this.claimedLevel = claimedLevel;
        this.rawText = rawText;
    }

    void analysed(String explanation, boolean usedFallback, Instant at) {
        this.explanation = explanation;
        this.explanationFallback = usedFallback;
        this.analyzedAt = at;
    }

    /** Set only by the verdict and review code (FR-EC-4: "Under review"). */
    public void updateStatus(Status status) {
        this.status = status;
    }

    public long getUserId() {
        return userId;
    }

    public long getSkillId() {
        return skillId;
    }

    public Level getClaimedLevel() {
        return claimedLevel;
    }

    public String getRawText() {
        return rawText;
    }

    public Status getStatus() {
        return status;
    }

    public String getExplanation() {
        return explanation;
    }

    public boolean isExplanationFallback() {
        return explanationFallback;
    }

    public Instant getAnalyzedAt() {
        return analyzedAt;
    }
}
