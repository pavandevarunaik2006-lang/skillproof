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

    /** APP: read with the student's GitHub App token. PUBLIC: a public repository cloned without a token (D58). */
    public enum Access { APP, PUBLIC }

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

    @Enumerated(EnumType.STRING)
    @Column(name = "access_mode", nullable = false, length = 8)
    private Access access = Access.APP;

    @Column(name = "public_login", length = 39)
    private String publicLogin;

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

    /** Marks this as a public repository whose commits by {@code login} count as the student's. */
    void usePublic(String login) {
        this.access = Access.PUBLIC;
        this.publicLogin = login;
    }

    /** Back to the GitHub App route, when the student later selects it through the app. */
    void useApp() {
        this.access = Access.APP;
        this.publicLogin = null;
    }

    public Access getAccess() {
        return access;
    }

    public String getPublicLogin() {
        return publicLogin;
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
