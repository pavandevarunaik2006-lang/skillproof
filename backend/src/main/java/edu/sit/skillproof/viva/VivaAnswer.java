package edu.sit.skillproof.viva;

import edu.sit.skillproof.common.BaseEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Table;
import java.time.Instant;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

/**
 * A student's answer and its grade (FR-CV-2, FR-CV-3). A late answer is kept and flagged.
 * FLAGGED means the grader output failed its checks twice and faculty must mark it (F3).
 */
@Entity
@Table(name = "viva_answers")
public class VivaAnswer extends BaseEntity {

    public enum GradeStatus { PENDING, GRADED, FLAGGED }

    @Column(name = "question_id", nullable = false)
    private long questionId;

    @Column(name = "answer_text", nullable = false, columnDefinition = "TEXT")
    private String answerText;

    @Column(name = "submitted_at", nullable = false)
    private Instant submittedAt;

    @Column(nullable = false)
    private boolean late;

    @Enumerated(EnumType.STRING)
    @Column(name = "grade_status", nullable = false, length = 16)
    private GradeStatus gradeStatus = GradeStatus.PENDING;

    @JdbcTypeCode(SqlTypes.TINYINT)
    @Column(name = "llm_score")
    private Integer llmScore;

    @Column(name = "llm_quote", columnDefinition = "TEXT")
    private String llmQuote;

    @Column(name = "llm_rationale", columnDefinition = "TEXT")
    private String llmRationale;

    @Column(name = "grade_note", columnDefinition = "TEXT")
    private String gradeNote;

    @JdbcTypeCode(SqlTypes.TINYINT)
    @Column(name = "faculty_score")
    private Integer facultyScore;

    protected VivaAnswer() {
        // for JPA
    }

    public VivaAnswer(long questionId, String answerText, Instant submittedAt, boolean late) {
        this.questionId = questionId;
        this.answerText = answerText;
        this.submittedAt = submittedAt;
        this.late = late;
    }

    void graded(int score, String quote, String rationale) {
        gradeStatus = GradeStatus.GRADED;
        llmScore = score;
        llmQuote = quote;
        llmRationale = rationale;
        gradeNote = null;
    }

    void flagged(String note) {
        gradeStatus = GradeStatus.FLAGGED;
        llmScore = null;
        llmQuote = null;
        llmRationale = null;
        gradeNote = note;
    }

    /** F3: faculty mark a flagged answer; this score then counts instead of the missing LLM grade. */
    public void scoredByFaculty(int score) {
        if (score < 0 || score > 3) {
            throw new IllegalArgumentException("score must be 0-3");
        }
        facultyScore = score;
    }

    public long getQuestionId() {
        return questionId;
    }

    public String getAnswerText() {
        return answerText;
    }

    public Instant getSubmittedAt() {
        return submittedAt;
    }

    public boolean isLate() {
        return late;
    }

    public GradeStatus getGradeStatus() {
        return gradeStatus;
    }

    public Integer getLlmScore() {
        return llmScore;
    }

    public String getLlmQuote() {
        return llmQuote;
    }

    public String getLlmRationale() {
        return llmRationale;
    }

    public String getGradeNote() {
        return gradeNote;
    }

    public Integer getFacultyScore() {
        return facultyScore;
    }
}
