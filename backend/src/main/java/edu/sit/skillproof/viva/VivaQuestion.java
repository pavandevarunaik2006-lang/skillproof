package edu.sit.skillproof.viva;

import edu.sit.skillproof.common.BaseEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import java.time.Instant;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

/**
 * One viva question (FR-CV-1). It keeps its own copy of the code it was built from and the
 * snippet hash, so it stays traceable after ClaimCheck replaces the evidence rows (D33).
 */
@Entity
@Table(name = "viva_questions")
public class VivaQuestion extends BaseEntity {

    /** The PRD rubric, stored with every question so a grade can be read against it later. */
    public static final String RUBRIC_JSON = "{\"0\":\"wrong or off-topic\",\"1\":\"vague, no reference to the code\","
            + "\"2\":\"correct and refers to the code\","
            + "\"3\":\"correct, refers to the code, and explains a trade-off or consequence\"}";

    @Column(name = "session_id", nullable = false)
    private long sessionId;

    @Column(nullable = false)
    private int position;

    @Column(name = "evidence_item_id")
    private Long evidenceItemId;

    @Column(name = "snippet_hash", nullable = false, length = 64, columnDefinition = "CHAR(64)")
    private String snippetHash;

    @Column(name = "file_path", nullable = false, length = 1024)
    private String filePath;

    @Column(name = "line_start", nullable = false)
    private int lineStart;

    @Column(name = "line_end", nullable = false)
    private int lineEnd;

    @Column(name = "snippet_text", columnDefinition = "MEDIUMTEXT")
    private String snippetText;

    /** Line number of the first line of {@link #snippetText} in the file. */
    @Column(name = "snippet_start", nullable = false)
    private int snippetStart;

    @Column(name = "prompt_text", nullable = false, columnDefinition = "TEXT")
    private String promptText;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "rubric_json", nullable = false)
    private String rubricJson = RUBRIC_JSON;

    @Column(name = "time_limit_s", nullable = false)
    private int timeLimitS;

    /** NFR-9: true when reused from an earlier session because new questions could not be generated. */
    @Column(name = "from_cache", nullable = false)
    private boolean fromCache;

    /** When the student first saw the question; the timer starts here (FR-CV-2). */
    @Column(name = "shown_at")
    private Instant shownAt;

    protected VivaQuestion() {
        // for JPA
    }

    public VivaQuestion(long sessionId, int position, Long evidenceItemId, String snippetHash, String filePath,
                        int lineStart, int lineEnd, String snippetText, int snippetStart, String promptText,
                        int timeLimitS, boolean fromCache) {
        this.sessionId = sessionId;
        this.position = position;
        this.evidenceItemId = evidenceItemId;
        this.snippetHash = snippetHash;
        this.filePath = filePath;
        this.lineStart = lineStart;
        this.lineEnd = lineEnd;
        this.snippetText = snippetText;
        this.snippetStart = snippetStart;
        this.promptText = promptText;
        this.timeLimitS = timeLimitS;
        this.fromCache = fromCache;
    }

    void shown(Instant at) {
        if (shownAt == null) {
            shownAt = at;
        }
    }

    public long getSessionId() {
        return sessionId;
    }

    public int getPosition() {
        return position;
    }

    public Long getEvidenceItemId() {
        return evidenceItemId;
    }

    public String getSnippetHash() {
        return snippetHash;
    }

    public String getFilePath() {
        return filePath;
    }

    public int getLineStart() {
        return lineStart;
    }

    public int getLineEnd() {
        return lineEnd;
    }

    public String getSnippetText() {
        return snippetText;
    }

    public int getSnippetStart() {
        return snippetStart;
    }

    public String getPromptText() {
        return promptText;
    }

    public String getRubricJson() {
        return rubricJson;
    }

    public int getTimeLimitS() {
        return timeLimitS;
    }

    public boolean isFromCache() {
        return fromCache;
    }

    public Instant getShownAt() {
        return shownAt;
    }
}
