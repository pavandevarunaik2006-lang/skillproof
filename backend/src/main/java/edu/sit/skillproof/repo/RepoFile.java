package edu.sit.skillproof.repo;

import edu.sit.skillproof.common.BaseEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.math.RoundingMode;

/** Per-file authorship from git blame (FR-EV-4). */
@Entity
@Table(name = "repo_files")
public class RepoFile extends BaseEntity {

    /** FR-EV-4: files where the student wrote under 30% of the lines are left out of CodeViva. */
    public static final BigDecimal MIN_SHARE_FOR_VIVA = new BigDecimal("0.30");

    @Column(name = "repo_id", nullable = false)
    private long repoId;

    @Column(nullable = false, length = 1024)
    private String path;

    @Column(name = "total_lines", nullable = false)
    private int totalLines;

    @Column(name = "student_lines", nullable = false)
    private int studentLines;

    protected RepoFile() {
        // for JPA
    }

    public RepoFile(long repoId, String path, int totalLines, int studentLines) {
        this.repoId = repoId;
        this.path = path;
        this.totalLines = totalLines;
        this.studentLines = studentLines;
    }

    /** Share of lines the student wrote, 0.0000 to 1.0000. */
    public BigDecimal share() {
        if (totalLines == 0) {
            return BigDecimal.ZERO.setScale(4);
        }
        return BigDecimal.valueOf(studentLines).divide(BigDecimal.valueOf(totalLines), 4, RoundingMode.HALF_UP);
    }

    public long getRepoId() {
        return repoId;
    }

    public String getPath() {
        return path;
    }

    public int getTotalLines() {
        return totalLines;
    }

    public int getStudentLines() {
        return studentLines;
    }
}
