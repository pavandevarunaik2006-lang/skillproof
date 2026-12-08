package edu.sit.skillproof.document;

import edu.sit.skillproof.common.BaseEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Table;

/** An uploaded certificate or project report (FR-EV-3). Only its extracted text is kept (D28). */
@Entity
@Table(name = "documents")
public class Document extends BaseEntity {

    public enum Kind { CERTIFICATE, REPORT }

    @Column(name = "user_id", nullable = false)
    private long userId;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private Kind kind;

    @Column(nullable = false)
    private String filename;

    @Column(nullable = false, length = 64, columnDefinition = "CHAR(64)")
    private String sha256;

    @Column(name = "size_bytes", nullable = false)
    private int sizeBytes;

    @Column(nullable = false)
    private int pages;

    @Column(nullable = false, columnDefinition = "MEDIUMTEXT")
    private String text;

    protected Document() {
        // for JPA
    }

    public Document(long userId, Kind kind, String filename, String sha256, int sizeBytes, int pages, String text) {
        this.userId = userId;
        this.kind = kind;
        this.filename = filename;
        this.sha256 = sha256;
        this.sizeBytes = sizeBytes;
        this.pages = pages;
        this.text = text;
    }

    public long getUserId() {
        return userId;
    }

    public Kind getKind() {
        return kind;
    }

    public String getFilename() {
        return filename;
    }

    public String getSha256() {
        return sha256;
    }

    public int getSizeBytes() {
        return sizeBytes;
    }

    public int getPages() {
        return pages;
    }

    public String getText() {
        return text;
    }
}
