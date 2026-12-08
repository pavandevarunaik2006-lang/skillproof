-- M1: evidence intake and ClaimCheck (FR-EV-1..4, FR-CC-1..4). Decisions D25-D30.

-- Alternative names for claim normalisation (FR-CC-1); filled by V4 from seed/skills.csv.
ALTER TABLE skills ADD COLUMN aliases VARCHAR(500) NULL;

-- FR-EV-1: one GitHub App connection per student. Tokens are AES-GCM encrypted (NFR-3).
CREATE TABLE github_connections (
    id                       BIGINT       NOT NULL AUTO_INCREMENT PRIMARY KEY,
    user_id                  BIGINT       NOT NULL,
    github_user_id           BIGINT       NOT NULL,
    github_login             VARCHAR(100) NOT NULL,
    access_token_enc         TEXT         NOT NULL,
    access_token_expires_at  TIMESTAMP(6) NULL,
    refresh_token_enc        TEXT         NULL,
    refresh_token_expires_at TIMESTAMP(6) NULL,
    created_at               TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    updated_at               TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
    CONSTRAINT fk_github_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
    CONSTRAINT uq_github_user UNIQUE (user_id)
);

-- FR-EV-2: ingest progress per selected repository.
ALTER TABLE repositories
    ADD COLUMN status     VARCHAR(16)  NOT NULL DEFAULT 'SELECTED',
    ADD COLUMN last_error VARCHAR(500) NULL,
    ADD CONSTRAINT ck_repos_status CHECK (status IN ('SELECTED', 'INGESTING', 'READY', 'FAILED'));

-- FR-EV-4: lines per file and how many the student wrote, from git blame.
CREATE TABLE repo_files (
    id            BIGINT        NOT NULL AUTO_INCREMENT PRIMARY KEY,
    repo_id       BIGINT        NOT NULL,
    path          VARCHAR(1024) NOT NULL,
    total_lines   INT           NOT NULL,
    student_lines INT           NOT NULL,
    created_at    TIMESTAMP(6)  NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    updated_at    TIMESTAMP(6)  NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
    CONSTRAINT fk_repo_files_repo FOREIGN KEY (repo_id) REFERENCES repositories (id) ON DELETE CASCADE,
    CONSTRAINT ck_repo_files_lines CHECK (student_lines BETWEEN 0 AND total_lines)
);
CREATE INDEX ix_repo_files_repo ON repo_files (repo_id);

-- FR-EV-3: uploaded certificates and project reports. Only the extracted text is kept, not the PDF (D28).
CREATE TABLE documents (
    id         BIGINT       NOT NULL AUTO_INCREMENT PRIMARY KEY,
    user_id    BIGINT       NOT NULL,
    kind       VARCHAR(16)  NOT NULL,
    filename   VARCHAR(255) NOT NULL,
    sha256     CHAR(64)     NOT NULL,
    size_bytes INT          NOT NULL,
    pages      INT          NOT NULL,
    text       MEDIUMTEXT   NOT NULL,
    created_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    updated_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
    CONSTRAINT fk_documents_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
    CONSTRAINT uq_documents_user_hash UNIQUE (user_id, sha256),
    CONSTRAINT ck_documents_kind CHECK (kind IN ('CERTIFICATE', 'REPORT'))
);

-- Evidence from a document points at it; evidence from code points at a repository.
ALTER TABLE evidence_items
    ADD COLUMN document_id BIGINT NULL AFTER repo_id,
    ADD CONSTRAINT fk_evidence_document FOREIGN KEY (document_id) REFERENCES documents (id) ON DELETE CASCADE;

-- FR-CC-4: the fact-only explanation shown with the evidence list.
ALTER TABLE claims
    ADD COLUMN explanation          TEXT         NULL,
    ADD COLUMN explanation_fallback BOOLEAN      NOT NULL DEFAULT FALSE,
    ADD COLUMN analyzed_at          TIMESTAMP(6) NULL;

-- Which student's action caused an LLM call, for the daily cap in a later milestone (NFR-10).
-- Pseudonymous ID only, like the audit log (D9).
ALTER TABLE llm_calls ADD COLUMN actor_id CHAR(36) NULL;
