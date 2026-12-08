package edu.sit.skillproof.repo;

import edu.sit.skillproof.common.BaseEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Table;
import java.time.Instant;

/** A GitHub repository the student selected for analysis (table "repositories"). */
@Entity
@Table(name = "repositories")
public class SourceRepo extends BaseEntity {

    public enum Status { SELECTED, INGESTING, READY, FAILED }

    @Column(name = "user_id", nullable = false)
    private long userId;

    @Column(name = "github_full_name", nullable = false, length = 200)
    private String githubFullName;

    @Column(name = "default_branch", nullable = false)
    private String defaultBranch;

    @Column(name = "head_sha", length = 40, columnDefinition = "CHAR(40)")
    private String headSha;

    @Column(name = "size_kb")
    private Integer sizeKb;

    @Column(name = "ingested_at")
    private Instant ingestedAt;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private Status status = Status.SELECTED;

    @Column(name = "last_error", length = 500)
    private String lastError;

    protected SourceRepo() {
        // for JPA
    }

    public SourceRepo(long userId, String githubFullName, String defaultBranch, int sizeKb) {
        this.userId = userId;
        this.githubFullName = githubFullName;
        this.defaultBranch = defaultBranch;
        this.sizeKb = sizeKb;
    }

    /** The key the AI service uses for this repo's workspace. Contains no personal data. */
    public String workspaceKey() {
        return "repo-" + getId();
    }

    void startIngest(String branch, int sizeKb) {
        this.defaultBranch = branch;
        this.sizeKb = sizeKb;
        this.status = Status.INGESTING;
        this.lastError = null;
    }

    void ingested(String headSha, Instant at) {
        this.headSha = headSha;
        this.ingestedAt = at;
        this.status = Status.READY;
        this.lastError = null;
    }

    void failed(String message) {
        this.status = Status.FAILED;
        this.lastError = message.length() > 500 ? message.substring(0, 500) : message;
    }

    public long getUserId() {
        return userId;
    }

    public String getGithubFullName() {
        return githubFullName;
    }

    public String getDefaultBranch() {
        return defaultBranch;
    }

    public String getHeadSha() {
        return headSha;
    }

    public Integer getSizeKb() {
        return sizeKb;
    }

    public Instant getIngestedAt() {
        return ingestedAt;
    }

    public Status getStatus() {
        return status;
    }

    public String getLastError() {
        return lastError;
    }
}
