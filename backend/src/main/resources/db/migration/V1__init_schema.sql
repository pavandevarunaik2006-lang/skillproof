-- SkillProof schema V1: every table in the PRD "Data model" section,
-- plus answer_marks (D11) and jobs (D12) from docs/DECISIONS.md.
-- Every table has id (BIGINT), created_at and updated_at.

CREATE TABLE users (
    id            BIGINT       NOT NULL AUTO_INCREMENT PRIMARY KEY,
    pseudo_id     CHAR(36)     NOT NULL,
    email         VARCHAR(254) NOT NULL,
    password_hash VARCHAR(100) NOT NULL,
    role          VARCHAR(16)  NOT NULL,
    name          VARCHAR(120) NOT NULL,
    usn           VARCHAR(20)  NULL,
    created_at    TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    updated_at    TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
    CONSTRAINT uq_users_email UNIQUE (email),
    CONSTRAINT uq_users_pseudo_id UNIQUE (pseudo_id),
    CONSTRAINT ck_users_role CHECK (role IN ('STUDENT', 'FACULTY', 'ADMIN'))
);

CREATE TABLE consents (
    id         BIGINT       NOT NULL AUTO_INCREMENT PRIMARY KEY,
    user_id    BIGINT       NOT NULL,
    version    VARCHAR(32)  NOT NULL,
    scope      VARCHAR(255) NOT NULL,
    granted_at TIMESTAMP(6) NOT NULL,
    revoked_at TIMESTAMP(6) NULL,
    created_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    updated_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
    CONSTRAINT fk_consents_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
);
CREATE INDEX ix_consents_user ON consents (user_id, granted_at);

CREATE TABLE skills (
    id              BIGINT       NOT NULL AUTO_INCREMENT PRIMARY KEY,
    code            VARCHAR(64)  NOT NULL,
    name            VARCHAR(120) NOT NULL,
    taxonomy_source VARCHAR(16)  NOT NULL,
    taxonomy_id     VARCHAR(255) NULL,
    category        VARCHAR(64)  NOT NULL,
    created_at      TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    updated_at      TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
    CONSTRAINT uq_skills_code UNIQUE (code),
    CONSTRAINT ck_skills_source CHECK (taxonomy_source IN ('ESCO', 'LIGHTCAST', 'CUSTOM'))
);

CREATE TABLE skill_edges (
    id            BIGINT       NOT NULL AUTO_INCREMENT PRIMARY KEY,
    from_skill_id BIGINT       NOT NULL,
    to_skill_id   BIGINT       NOT NULL,
    type          VARCHAR(16)  NOT NULL,
    created_at    TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    updated_at    TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
    CONSTRAINT fk_edges_from FOREIGN KEY (from_skill_id) REFERENCES skills (id),
    CONSTRAINT fk_edges_to FOREIGN KEY (to_skill_id) REFERENCES skills (id),
    CONSTRAINT uq_edges UNIQUE (from_skill_id, to_skill_id, type),
    CONSTRAINT ck_edges_type CHECK (type IN ('PREREQUISITE', 'RELATED'))
);

CREATE TABLE claims (
    id            BIGINT       NOT NULL AUTO_INCREMENT PRIMARY KEY,
    user_id       BIGINT       NOT NULL,
    skill_id      BIGINT       NOT NULL,
    claimed_level VARCHAR(16)  NOT NULL,
    raw_text      VARCHAR(255) NOT NULL,
    status        VARCHAR(16)  NOT NULL DEFAULT 'PENDING',
    created_at    TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    updated_at    TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
    CONSTRAINT fk_claims_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
    CONSTRAINT fk_claims_skill FOREIGN KEY (skill_id) REFERENCES skills (id),
    CONSTRAINT ck_claims_level CHECK (claimed_level IN ('BEGINNER', 'INTERMEDIATE', 'ADVANCED')),
    CONSTRAINT ck_claims_status CHECK (status IN ('PENDING', 'ASSESSED', 'UNDER_REVIEW'))
);

CREATE TABLE repositories (
    id               BIGINT       NOT NULL AUTO_INCREMENT PRIMARY KEY,
    user_id          BIGINT       NOT NULL,
    github_full_name VARCHAR(200) NOT NULL,
    default_branch   VARCHAR(255) NOT NULL,
    head_sha         CHAR(40)     NULL,
    size_kb          INT          NULL,
    ingested_at      TIMESTAMP(6) NULL,
    created_at       TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    updated_at       TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
    CONSTRAINT fk_repos_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
    CONSTRAINT uq_repos_user_name UNIQUE (user_id, github_full_name)
);

CREATE TABLE evidence_items (
    id             BIGINT        NOT NULL AUTO_INCREMENT PRIMARY KEY,
    claim_id       BIGINT        NOT NULL,
    repo_id        BIGINT        NULL,
    type           VARCHAR(16)   NOT NULL,
    file_path      VARCHAR(1024) NOT NULL,
    line_start     INT           NULL,
    line_end       INT           NULL,
    rule_id        VARCHAR(64)   NULL,
    level          TINYINT       NOT NULL,
    authored_share DECIMAL(5, 4) NULL,
    created_at     TIMESTAMP(6)  NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    updated_at     TIMESTAMP(6)  NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
    CONSTRAINT fk_evidence_claim FOREIGN KEY (claim_id) REFERENCES claims (id) ON DELETE CASCADE,
    CONSTRAINT fk_evidence_repo FOREIGN KEY (repo_id) REFERENCES repositories (id) ON DELETE CASCADE,
    CONSTRAINT ck_evidence_type CHECK (type IN ('CODE', 'MANIFEST', 'CERTIFICATE', 'REPORT')),
    CONSTRAINT ck_evidence_level CHECK (level BETWEEN 1 AND 3),
    -- FR-EV-3: certificates and reports never count above level 1
    CONSTRAINT ck_evidence_doc_level CHECK (type IN ('CODE', 'MANIFEST') OR level = 1)
);
CREATE INDEX ix_evidence_claim ON evidence_items (claim_id);

CREATE TABLE viva_sessions (
    id               BIGINT       NOT NULL AUTO_INCREMENT PRIMARY KEY,
    user_id          BIGINT       NOT NULL,
    claim_id         BIGINT       NOT NULL,
    mode             VARCHAR(16)  NOT NULL,
    time_extension_s INT          NOT NULL DEFAULT 0,
    started_at       TIMESTAMP(6) NOT NULL,
    finished_at      TIMESTAMP(6) NULL,
    created_at       TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    updated_at       TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
    CONSTRAINT fk_viva_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
    CONSTRAINT fk_viva_claim FOREIGN KEY (claim_id) REFERENCES claims (id) ON DELETE CASCADE,
    CONSTRAINT ck_viva_mode CHECK (mode IN ('ASSESSED', 'PRACTICE', 'LIVEPROOF'))
);

CREATE TABLE viva_questions (
    id               BIGINT       NOT NULL AUTO_INCREMENT PRIMARY KEY,
    session_id       BIGINT       NOT NULL,
    evidence_item_id BIGINT       NOT NULL,
    snippet_hash     CHAR(64)     NOT NULL,
    prompt_text      TEXT         NOT NULL,
    rubric_json      JSON         NOT NULL,
    time_limit_s     INT          NOT NULL DEFAULT 180,
    created_at       TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    updated_at       TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
    CONSTRAINT fk_questions_session FOREIGN KEY (session_id) REFERENCES viva_sessions (id) ON DELETE CASCADE,
    CONSTRAINT fk_questions_evidence FOREIGN KEY (evidence_item_id) REFERENCES evidence_items (id) ON DELETE CASCADE
);

CREATE TABLE viva_answers (
    id            BIGINT       NOT NULL AUTO_INCREMENT PRIMARY KEY,
    question_id   BIGINT       NOT NULL,
    answer_text   TEXT         NOT NULL,
    submitted_at  TIMESTAMP(6) NOT NULL,
    late          BOOLEAN      NOT NULL DEFAULT FALSE,
    llm_score     TINYINT      NULL,
    llm_quote     TEXT         NULL,
    llm_rationale TEXT         NULL,
    faculty_score TINYINT      NULL,
    created_at    TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    updated_at    TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
    CONSTRAINT fk_answers_question FOREIGN KEY (question_id) REFERENCES viva_questions (id) ON DELETE CASCADE,
    CONSTRAINT ck_answers_llm_score CHECK (llm_score IS NULL OR llm_score BETWEEN 0 AND 3),
    CONSTRAINT ck_answers_faculty_score CHECK (faculty_score IS NULL OR faculty_score BETWEEN 0 AND 3)
);

-- D11: one row per faculty rater per answer, for blind double-marking (FR-FR-3)
CREATE TABLE answer_marks (
    id          BIGINT       NOT NULL AUTO_INCREMENT PRIMARY KEY,
    answer_id   BIGINT       NOT NULL,
    reviewer_id BIGINT       NOT NULL,
    score       TINYINT      NOT NULL,
    note        TEXT         NULL,
    created_at  TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    updated_at  TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
    CONSTRAINT fk_marks_answer FOREIGN KEY (answer_id) REFERENCES viva_answers (id) ON DELETE CASCADE,
    CONSTRAINT fk_marks_reviewer FOREIGN KEY (reviewer_id) REFERENCES users (id),
    CONSTRAINT uq_marks UNIQUE (answer_id, reviewer_id),
    CONSTRAINT ck_marks_score CHECK (score BETWEEN 0 AND 3)
);

CREATE TABLE modify_tasks (
    id               BIGINT        NOT NULL AUTO_INCREMENT PRIMARY KEY,
    session_id       BIGINT        NOT NULL,
    evidence_item_id BIGINT        NOT NULL,
    instruction      TEXT          NOT NULL,
    test_bundle_ref  VARCHAR(512)  NOT NULL,
    patch_text       MEDIUMTEXT    NULL,
    passed           BOOLEAN       NULL,
    run_log_ref      VARCHAR(512)  NULL,
    created_at       TIMESTAMP(6)  NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    updated_at       TIMESTAMP(6)  NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
    CONSTRAINT fk_modify_session FOREIGN KEY (session_id) REFERENCES viva_sessions (id) ON DELETE CASCADE,
    CONSTRAINT fk_modify_evidence FOREIGN KEY (evidence_item_id) REFERENCES evidence_items (id) ON DELETE CASCADE
);

CREATE TABLE verdicts (
    id             BIGINT        NOT NULL AUTO_INCREMENT PRIMARY KEY,
    claim_id       BIGINT        NOT NULL,
    state          VARCHAR(16)   NOT NULL,
    point_estimate DECIMAL(6, 5) NOT NULL,
    ci_low         DECIMAL(6, 5) NOT NULL,
    ci_high        DECIMAL(6, 5) NOT NULL,
    needs_review   BOOLEAN       NOT NULL,
    inputs_hash    CHAR(64)      NOT NULL,
    computed_at    TIMESTAMP(6)  NOT NULL,
    created_at     TIMESTAMP(6)  NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    updated_at     TIMESTAMP(6)  NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
    CONSTRAINT fk_verdicts_claim FOREIGN KEY (claim_id) REFERENCES claims (id) ON DELETE CASCADE,
    CONSTRAINT ck_verdicts_state CHECK (state IN ('SUPPORTED', 'WEAK', 'INSUFFICIENT'))
);

CREATE TABLE reviews (
    id          BIGINT       NOT NULL AUTO_INCREMENT PRIMARY KEY,
    verdict_id  BIGINT       NOT NULL,
    reviewer_id BIGINT       NOT NULL,
    action      VARCHAR(16)  NOT NULL,
    new_state   VARCHAR(16)  NOT NULL,
    note        TEXT         NOT NULL,
    created_at  TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    updated_at  TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
    CONSTRAINT fk_reviews_verdict FOREIGN KEY (verdict_id) REFERENCES verdicts (id) ON DELETE CASCADE,
    CONSTRAINT fk_reviews_reviewer FOREIGN KEY (reviewer_id) REFERENCES users (id),
    CONSTRAINT ck_reviews_action CHECK (action IN ('CONFIRM', 'OVERRIDE')),
    CONSTRAINT ck_reviews_state CHECK (new_state IN ('SUPPORTED', 'WEAK', 'INSUFFICIENT'))
);

CREATE TABLE appeals (
    id         BIGINT       NOT NULL AUTO_INCREMENT PRIMARY KEY,
    verdict_id BIGINT       NOT NULL,
    user_id    BIGINT       NOT NULL,
    reason     TEXT         NOT NULL,
    status     VARCHAR(16)  NOT NULL DEFAULT 'OPEN',
    created_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    updated_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
    CONSTRAINT fk_appeals_verdict FOREIGN KEY (verdict_id) REFERENCES verdicts (id) ON DELETE CASCADE,
    CONSTRAINT fk_appeals_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
    CONSTRAINT ck_appeals_status CHECK (status IN ('OPEN', 'RESOLVED'))
);

-- P1 tables (LiveProof); created now so later migrations only add, never reshape
CREATE TABLE badges (
    id               BIGINT       NOT NULL AUTO_INCREMENT PRIMARY KEY,
    verdict_id       BIGINT       NOT NULL,
    public_slug      VARCHAR(64)  NOT NULL,
    status           VARCHAR(20)  NOT NULL DEFAULT 'ACTIVE',
    last_verified_at TIMESTAMP(6) NULL,
    ob3_json         JSON         NULL,
    created_at       TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    updated_at       TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
    CONSTRAINT fk_badges_verdict FOREIGN KEY (verdict_id) REFERENCES verdicts (id) ON DELETE CASCADE,
    CONSTRAINT uq_badges_slug UNIQUE (public_slug),
    CONSTRAINT ck_badges_status CHECK (status IN ('ACTIVE', 'RE_VERIFIED', 'NOT_RE_VERIFIED', 'DECLINED'))
);

CREATE TABLE recheck_requests (
    id              BIGINT       NOT NULL AUTO_INCREMENT PRIMARY KEY,
    badge_id        BIGINT       NOT NULL,
    requester_email VARCHAR(254) NOT NULL,
    status          VARCHAR(16)  NOT NULL DEFAULT 'PENDING',
    viva_session_id BIGINT       NULL,
    created_at      TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    updated_at      TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
    CONSTRAINT fk_recheck_badge FOREIGN KEY (badge_id) REFERENCES badges (id) ON DELETE CASCADE,
    CONSTRAINT fk_recheck_session FOREIGN KEY (viva_session_id) REFERENCES viva_sessions (id) ON DELETE SET NULL,
    CONSTRAINT ck_recheck_status CHECK (status IN ('PENDING', 'ACCEPTED', 'DECLINED', 'COMPLETED'))
);

-- D9: actors are pseudonymous IDs, not foreign keys, so deleting a user never edits this table
CREATE TABLE audit_log (
    id             BIGINT       NOT NULL AUTO_INCREMENT PRIMARY KEY,
    actor_id       CHAR(36)     NULL,
    entity         VARCHAR(64)  NOT NULL,
    entity_id      VARCHAR(64)  NULL,
    action         VARCHAR(64)  NOT NULL,
    old_value_json JSON         NULL,
    new_value_json JSON         NULL,
    at             TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    created_at     TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    updated_at     TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6)
);
CREATE INDEX ix_audit_entity ON audit_log (entity, entity_id);

-- FR-FR-4: the database itself refuses to change or remove audit rows
CREATE TRIGGER audit_log_no_update BEFORE UPDATE ON audit_log
    FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'audit_log is append-only';

CREATE TRIGGER audit_log_no_delete BEFORE DELETE ON audit_log
    FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'audit_log is append-only';

CREATE TABLE llm_calls (
    id            BIGINT       NOT NULL AUTO_INCREMENT PRIMARY KEY,
    purpose       VARCHAR(32)  NOT NULL,
    model         VARCHAR(100) NOT NULL,
    prompt_hash   CHAR(64)     NOT NULL,
    input_tokens  INT          NOT NULL DEFAULT 0,
    output_tokens INT          NOT NULL DEFAULT 0,
    latency_ms    INT          NOT NULL DEFAULT 0,
    schema_valid  BOOLEAN      NOT NULL,
    created_at    TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    updated_at    TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6)
);

-- D12: background jobs behind GET /jobs/{id}
CREATE TABLE jobs (
    id          BIGINT       NOT NULL AUTO_INCREMENT PRIMARY KEY,
    user_id     BIGINT       NOT NULL,
    type        VARCHAR(32)  NOT NULL,
    status      VARCHAR(16)  NOT NULL DEFAULT 'QUEUED',
    payload     JSON         NULL,
    result      JSON         NULL,
    error       TEXT         NULL,
    finished_at TIMESTAMP(6) NULL,
    created_at  TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    updated_at  TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
    CONSTRAINT fk_jobs_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
    CONSTRAINT ck_jobs_status CHECK (status IN ('QUEUED', 'RUNNING', 'DONE', 'FAILED'))
);
