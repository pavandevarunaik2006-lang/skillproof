package edu.sit.skillproof.review;

import edu.sit.skillproof.common.BaseEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

/** One faculty mark for one answer in blind double-marking (FR-FR-3, D11). Never changes the verdict. */
@Entity
@Table(name = "answer_marks")
public class AnswerMark extends BaseEntity {

    @Column(name = "answer_id", nullable = false)
    private long answerId;

    @Column(name = "reviewer_id", nullable = false)
    private long reviewerId;

    @JdbcTypeCode(SqlTypes.TINYINT)
    @Column(nullable = false)
    private int score;

    @Column(columnDefinition = "TEXT")
    private String note;

    protected AnswerMark() {
        // for JPA
    }

    public AnswerMark(long answerId, long reviewerId, int score, String note) {
        this.answerId = answerId;
        this.reviewerId = reviewerId;
        this.score = score;
        this.note = note;
    }

    public long getAnswerId() {
        return answerId;
    }

    public long getReviewerId() {
        return reviewerId;
    }

    public int getScore() {
        return score;
    }

    public String getNote() {
        return note;
    }
}
