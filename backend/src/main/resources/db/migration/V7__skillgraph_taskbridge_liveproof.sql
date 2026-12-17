-- M4 (P1): TaskBridge role profiles and practice challenges, LiveProof badge and re-check fields.
-- skill_edges, badges and recheck_requests already exist (V1); V8 seeds edges and roles.

-- FR-TB-1, D48: a target role and the skills it needs, at a minimum claimed level.
CREATE TABLE role_profiles (
    id         BIGINT       NOT NULL AUTO_INCREMENT PRIMARY KEY,
    code       VARCHAR(64)  NOT NULL,
    name       VARCHAR(120) NOT NULL,
    language   VARCHAR(16)  NOT NULL,
    created_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    updated_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
    CONSTRAINT uq_role_profiles_code UNIQUE (code),
    CONSTRAINT ck_role_profiles_language CHECK (language IN ('python', 'node', 'java'))
);

CREATE TABLE role_skills (
    id         BIGINT       NOT NULL AUTO_INCREMENT PRIMARY KEY,
    role_id    BIGINT       NOT NULL,
    skill_id   BIGINT       NOT NULL,
    min_level  VARCHAR(16)  NOT NULL,
    created_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    updated_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
    CONSTRAINT fk_role_skills_role FOREIGN KEY (role_id) REFERENCES role_profiles (id) ON DELETE CASCADE,
    CONSTRAINT fk_role_skills_skill FOREIGN KEY (skill_id) REFERENCES skills (id),
    CONSTRAINT uq_role_skills UNIQUE (role_id, skill_id),
    CONSTRAINT ck_role_skills_level CHECK (min_level IN ('BEGINNER', 'INTERMEDIATE', 'ADVANCED'))
);

-- FR-TB-2, D50: practice challenges are shared by every student (no student code goes in).
-- Only READY rows are shown: the sandbox ran the hidden tests on the reference and they passed.
CREATE TABLE challenges (
    id             BIGINT       NOT NULL AUTO_INCREMENT PRIMARY KEY,
    skill_id       BIGINT       NOT NULL,
    language       VARCHAR(16)  NOT NULL,
    status         VARCHAR(16)  NOT NULL DEFAULT 'GENERATING',
    title          VARCHAR(200) NULL,
    statement      TEXT         NULL,
    file_path      VARCHAR(200) NULL,
    starter_code   MEDIUMTEXT   NULL,
    tests          MEDIUMTEXT   NULL,
    reference_code MEDIUMTEXT   NULL,
    reject_reason  VARCHAR(500) NULL,
    seed           VARCHAR(64)  NOT NULL,
    created_at     TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    updated_at     TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
    CONSTRAINT fk_challenges_skill FOREIGN KEY (skill_id) REFERENCES skills (id),
    CONSTRAINT ck_challenges_language CHECK (language IN ('python', 'node', 'java')),
    CONSTRAINT ck_challenges_status CHECK (status IN ('GENERATING', 'READY', 'REJECTED'))
);
CREATE INDEX ix_challenges_skill_language ON challenges (skill_id, language, status);

-- A student's practice attempt. Practice only: attempts never feed a verdict (principle 1).
CREATE TABLE challenge_attempts (
    id           BIGINT       NOT NULL AUTO_INCREMENT PRIMARY KEY,
    challenge_id BIGINT       NOT NULL,
    user_id      BIGINT       NOT NULL,
    content      MEDIUMTEXT   NOT NULL,
    status       VARCHAR(16)  NOT NULL DEFAULT 'RUNNING',
    run_status   VARCHAR(16)  NULL,
    passed       BOOLEAN      NULL,
    output       TEXT         NULL,
    created_at   TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    updated_at   TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
    CONSTRAINT fk_attempts_challenge FOREIGN KEY (challenge_id) REFERENCES challenges (id) ON DELETE CASCADE,
    CONSTRAINT fk_attempts_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
    CONSTRAINT ck_attempts_status CHECK (status IN ('RUNNING', 'DONE'))
);
CREATE INDEX ix_attempts_user_challenge ON challenge_attempts (user_id, challenge_id);

-- FR-LP-1: the name the student chose to show on a public badge (blank shows no name, NFR-2).
ALTER TABLE badges ADD COLUMN holder_name VARCHAR(120) NULL AFTER public_slug;

-- FR-LP-2, D51: the outcome of a re-check, when it closed, and the requester email removed
-- 30 days after closing (so the column becomes nullable).
ALTER TABLE recheck_requests MODIFY requester_email VARCHAR(254) NULL;
ALTER TABLE recheck_requests ADD COLUMN result VARCHAR(20) NULL AFTER status;
ALTER TABLE recheck_requests ADD COLUMN closed_at TIMESTAMP(6) NULL AFTER viva_session_id;
ALTER TABLE recheck_requests ADD CONSTRAINT ck_recheck_result
    CHECK (result IS NULL OR result IN ('RE_VERIFIED', 'NOT_RE_VERIFIED', 'DECLINED', 'EXPIRED'));
