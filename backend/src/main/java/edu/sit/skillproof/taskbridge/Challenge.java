package edu.sit.skillproof.taskbridge;

import edu.sit.skillproof.common.BaseEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Table;

/**
 * A practice challenge for one skill in one sandbox language (FR-TB-2, D50). Shared by every
 * student. READY only after the sandbox showed the hidden tests failing on the starter and
 * passing on the reference; the tests and the reference are never sent to students.
 */
@Entity
@Table(name = "challenges")
public class Challenge extends BaseEntity {

    public enum Status { GENERATING, READY, REJECTED }

    @Column(name = "skill_id", nullable = false)
    private long skillId;

    @Column(nullable = false, length = 16)
    private String language;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private Status status;

    @Column(length = 200)
    private String title;

    @Column(columnDefinition = "TEXT")
    private String statement;

    @Column(name = "file_path", length = 200)
    private String filePath;

    @Column(name = "starter_code", columnDefinition = "MEDIUMTEXT")
    private String starterCode;

    /** "name\n" followed by the hidden test file's content. */
    @Column(columnDefinition = "MEDIUMTEXT")
    private String tests;

    @Column(name = "reference_code", columnDefinition = "MEDIUMTEXT")
    private String referenceCode;

    @Column(name = "reject_reason", length = 500)
    private String rejectReason;

    @Column(nullable = false, length = 64)
    private String seed;

    protected Challenge() {
        // for JPA
    }

    public Challenge(long skillId, String language, String seed) {
        this.skillId = skillId;
        this.language = language;
        this.seed = seed;
        this.status = Status.GENERATING;
    }

    public void ready(String title, String statement, String filePath, String starterCode, String testName,
                      String testContent, String referenceCode) {
        this.status = Status.READY;
        this.title = title;
        this.statement = statement;
        this.filePath = filePath;
        this.starterCode = starterCode;
        this.tests = testName + "\n" + testContent;
        this.referenceCode = referenceCode;
        this.rejectReason = null;
    }

    public void rejected(String reason) {
        this.status = Status.REJECTED;
        this.rejectReason = reason == null ? null : reason.substring(0, Math.min(500, reason.length()));
    }

    public String testName() {
        return tests == null ? null : tests.substring(0, tests.indexOf('\n'));
    }

    public String testContent() {
        return tests == null ? null : tests.substring(tests.indexOf('\n') + 1);
    }

    public long getSkillId() {
        return skillId;
    }

    public String getLanguage() {
        return language;
    }

    public Status getStatus() {
        return status;
    }

    public String getTitle() {
        return title;
    }

    public String getStatement() {
        return statement;
    }

    public String getFilePath() {
        return filePath;
    }

    public String getStarterCode() {
        return starterCode;
    }

    public String getReferenceCode() {
        return referenceCode;
    }

    public String getRejectReason() {
        return rejectReason;
    }

    public String getSeed() {
        return seed;
    }
}
