package edu.sit.skillproof.claim;

import edu.sit.skillproof.common.BaseEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

/** One ClaimCheck match (FR-CC-2): file, lines, rule and evidence level 1-3. */
@Entity
@Table(name = "evidence_items")
public class EvidenceItem extends BaseEntity {

    public enum Type { CODE, MANIFEST, CERTIFICATE, REPORT }

    @Column(name = "claim_id", nullable = false)
    private long claimId;

    @Column(name = "repo_id")
    private Long repoId;

    @Column(name = "document_id")
    private Long documentId;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private Type type;

    @Column(name = "file_path", nullable = false, length = 1024)
    private String filePath;

    @Column(name = "line_start")
    private Integer lineStart;

    @Column(name = "line_end")
    private Integer lineEnd;

    @Column(name = "rule_id", length = 64)
    private String ruleId;

    @JdbcTypeCode(SqlTypes.TINYINT)
    @Column(nullable = false)
    private int level;

    @Column(name = "authored_share", precision = 5, scale = 4)
    private BigDecimal authoredShare;

    protected EvidenceItem() {
        // for JPA
    }

    public EvidenceItem(long claimId, Long repoId, Long documentId, Type type, String filePath, Integer lineStart,
                        Integer lineEnd, String ruleId, int level, BigDecimal authoredShare) {
        this.claimId = claimId;
        this.repoId = repoId;
        this.documentId = documentId;
        this.type = type;
        this.filePath = filePath;
        this.lineStart = lineStart;
        this.lineEnd = lineEnd;
        this.ruleId = ruleId;
        this.level = level;
        this.authoredShare = authoredShare;
    }

    public long getClaimId() {
        return claimId;
    }

    public Long getRepoId() {
        return repoId;
    }

    public Long getDocumentId() {
        return documentId;
    }

    public Type getType() {
        return type;
    }

    public String getFilePath() {
        return filePath;
    }

    public Integer getLineStart() {
        return lineStart;
    }

    public Integer getLineEnd() {
        return lineEnd;
    }

    public String getRuleId() {
        return ruleId;
    }

    public int getLevel() {
        return level;
    }

    public BigDecimal getAuthoredShare() {
        return authoredShare;
    }
}
