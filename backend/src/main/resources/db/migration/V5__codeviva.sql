-- M2: CodeViva (FR-CV-1..5). Decisions D32-D38.

-- A session is prepared in the background, then answered question by question.
ALTER TABLE viva_sessions
    ADD COLUMN status     VARCHAR(16) NOT NULL DEFAULT 'PREPARING' AFTER mode,
    ADD COLUMN seed       CHAR(32)    NULL AFTER status,
    ADD COLUMN last_error TEXT        NULL AFTER finished_at,
    ADD CONSTRAINT ck_viva_status CHECK (status IN ('PREPARING', 'READY', 'FINISHED', 'FAILED'));

CREATE INDEX ix_viva_sessions_claim ON viva_sessions (claim_id, mode);

-- D33: a question keeps its own copy of the code it was built from, so re-running ClaimCheck
-- (which replaces evidence rows) never deletes a viva. The evidence link becomes optional.
ALTER TABLE viva_questions
    DROP FOREIGN KEY fk_questions_evidence;
ALTER TABLE viva_questions
    MODIFY evidence_item_id BIGINT NULL,
    ADD COLUMN position     INT           NOT NULL DEFAULT 0 AFTER session_id,
    ADD COLUMN file_path    VARCHAR(1024) NOT NULL DEFAULT '' AFTER snippet_hash,
    ADD COLUMN line_start   INT           NOT NULL DEFAULT 1 AFTER file_path,
    ADD COLUMN line_end     INT           NOT NULL DEFAULT 1 AFTER line_start,
    ADD COLUMN snippet_text MEDIUMTEXT    NULL AFTER line_end,
    ADD COLUMN snippet_start INT          NOT NULL DEFAULT 1 AFTER snippet_text,
    ADD COLUMN from_cache   BOOLEAN       NOT NULL DEFAULT FALSE AFTER time_limit_s,
    ADD COLUMN shown_at     TIMESTAMP(6)  NULL AFTER from_cache,
    ADD CONSTRAINT fk_questions_evidence FOREIGN KEY (evidence_item_id) REFERENCES evidence_items (id) ON DELETE SET NULL,
    ADD CONSTRAINT uq_questions_position UNIQUE (session_id, position);

-- FR-CV-3: a grade is PENDING until the grader answers, then GRADED or FLAGGED for faculty (F3).
ALTER TABLE viva_answers
    ADD COLUMN grade_status VARCHAR(16) NOT NULL DEFAULT 'PENDING' AFTER late,
    ADD COLUMN grade_note   TEXT        NULL AFTER llm_rationale,
    ADD CONSTRAINT ck_answers_grade_status CHECK (grade_status IN ('PENDING', 'GRADED', 'FLAGGED')),
    ADD CONSTRAINT uq_answers_question UNIQUE (question_id);

-- FR-CV-4: one modify task per session. Instruction and test bundle exist only once the task is READY.
ALTER TABLE modify_tasks
    DROP FOREIGN KEY fk_modify_evidence;
ALTER TABLE modify_tasks
    MODIFY evidence_item_id BIGINT       NULL,
    MODIFY instruction      TEXT         NULL,
    MODIFY test_bundle_ref  VARCHAR(512) NULL,
    ADD COLUMN status        VARCHAR(16)   NOT NULL DEFAULT 'PREPARING' AFTER evidence_item_id,
    ADD COLUMN file_path     VARCHAR(1024) NULL AFTER status,
    ADD COLUMN original_text MEDIUMTEXT    NULL AFTER instruction,
    ADD COLUMN unavailable_reason TEXT     NULL AFTER original_text,
    ADD COLUMN submitted_at  TIMESTAMP(6)  NULL AFTER patch_text,
    ADD COLUMN run_status    VARCHAR(16)   NULL AFTER passed,
    ADD COLUMN run_summary   TEXT          NULL AFTER run_status,
    ADD COLUMN run_output    TEXT          NULL AFTER run_summary,
    ADD CONSTRAINT fk_modify_evidence FOREIGN KEY (evidence_item_id) REFERENCES evidence_items (id) ON DELETE SET NULL,
    ADD CONSTRAINT uq_modify_session UNIQUE (session_id),
    ADD CONSTRAINT ck_modify_status CHECK (status IN ('PREPARING', 'READY', 'UNAVAILABLE', 'RUNNING', 'DONE')),
    ADD CONSTRAINT ck_modify_run_status CHECK (run_status IS NULL OR run_status IN ('passed', 'failed', 'timeout', 'error'));

-- NFR-10: the daily cap counts a student's LLM calls by day.
CREATE INDEX ix_llm_calls_actor ON llm_calls (actor_id, created_at);
