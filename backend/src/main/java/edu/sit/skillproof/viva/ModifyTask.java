package edu.sit.skillproof.viva;

import edu.sit.skillproof.common.BaseEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Table;
import java.time.Instant;

/**
 * The session's modify task (FR-CV-4): an instruction, hidden tests kept by the AI service
 * ({@code testBundleRef}), the student's patch and the sandbox result. UNAVAILABLE means no
 * task could be verified for this code; it never counts against the student (D35).
 */
@Entity
@Table(name = "modify_tasks")
public class ModifyTask extends BaseEntity {

    public enum Status { PREPARING, READY, UNAVAILABLE, RUNNING, DONE }

    @Column(name = "session_id", nullable = false)
    private long sessionId;

    @Column(name = "evidence_item_id")
    private Long evidenceItemId;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private Status status = Status.PREPARING;

    @Column(name = "file_path", length = 1024)
    private String filePath;

    @Column(columnDefinition = "TEXT")
    private String instruction;

    @Column(name = "original_text", columnDefinition = "MEDIUMTEXT")
    private String originalText;

    @Column(name = "unavailable_reason", columnDefinition = "TEXT")
    private String unavailableReason;

    @Column(name = "test_bundle_ref", length = 512)
    private String testBundleRef;

    @Column(name = "patch_text", columnDefinition = "MEDIUMTEXT")
    private String patchText;

    @Column(name = "submitted_at")
    private Instant submittedAt;

    private Boolean passed;

    @Column(name = "run_status", length = 16)
    private String runStatus;

    @Column(name = "run_summary", columnDefinition = "TEXT")
    private String runSummary;

    @Column(name = "run_output", columnDefinition = "TEXT")
    private String runOutput;

    @Column(name = "run_log_ref", length = 512)
    private String runLogRef;

    protected ModifyTask() {
        // for JPA
    }

    public ModifyTask(long sessionId, Long evidenceItemId, String filePath) {
        this.sessionId = sessionId;
        this.evidenceItemId = evidenceItemId;
        this.filePath = filePath;
    }

    public String taskKey() {
        return "task-" + getId();
    }

    void ready(String instruction, String originalText, String testBundleRef) {
        status = Status.READY;
        this.instruction = instruction;
        this.originalText = originalText;
        this.testBundleRef = testBundleRef;
    }

    void unavailable(String reason) {
        status = Status.UNAVAILABLE;
        unavailableReason = reason;
    }

    void running(Instant at) {
        status = Status.RUNNING;
        submittedAt = at;
    }

    void done(boolean passed, String runStatus, String summary, String output, String patch, String logRef) {
        status = Status.DONE;
        this.passed = passed;
        this.runStatus = runStatus;
        this.runSummary = summary;
        this.runOutput = output;
        this.patchText = patch;
        this.runLogRef = logRef;
    }

    /** The run could not happen (sandbox down): the student may submit again. */
    void notRun(String summary) {
        status = Status.READY;
        runStatus = "error";
        runSummary = summary;
    }

    public long getSessionId() {
        return sessionId;
    }

    public Long getEvidenceItemId() {
        return evidenceItemId;
    }

    public Status getStatus() {
        return status;
    }

    public String getFilePath() {
        return filePath;
    }

    public String getInstruction() {
        return instruction;
    }

    public String getOriginalText() {
        return originalText;
    }

    public String getUnavailableReason() {
        return unavailableReason;
    }

    public String getTestBundleRef() {
        return testBundleRef;
    }

    public String getPatchText() {
        return patchText;
    }

    public Instant getSubmittedAt() {
        return submittedAt;
    }

    public Boolean getPassed() {
        return passed;
    }

    public String getRunStatus() {
        return runStatus;
    }

    public String getRunSummary() {
        return runSummary;
    }

    public String getRunOutput() {
        return runOutput;
    }

    public String getRunLogRef() {
        return runLogRef;
    }
}
