-- M3: EvidenceCard, faculty review, appeals (FR-EC-1..4, FR-FR-1..4). Decisions D39-D45.

-- NFR-7 / FR-EC-2: a verdict stores the rules version, the threshold it was compared with, the reason
-- codes and every observation (with its source record), so the card can be explained years later.
ALTER TABLE verdicts
    ADD COLUMN session_id    BIGINT        NULL AFTER claim_id,
    ADD COLUMN threshold     DECIMAL(3, 2) NOT NULL DEFAULT 0.50 AFTER ci_high,
    ADD COLUMN ladder_level  TINYINT       NOT NULL DEFAULT 0 AFTER threshold,
    ADD COLUMN reasons       JSON          NULL AFTER needs_review,
    ADD COLUMN observations  JSON          NULL AFTER reasons,
    ADD COLUMN rules_version VARCHAR(32)   NOT NULL DEFAULT 'rules-v1' AFTER inputs_hash,
    ADD CONSTRAINT fk_verdicts_session FOREIGN KEY (session_id) REFERENCES viva_sessions (id) ON DELETE SET NULL,
    ADD CONSTRAINT ck_verdicts_ladder CHECK (ladder_level BETWEEN 0 AND 5);
CREATE INDEX ix_verdicts_claim ON verdicts (claim_id, computed_at);
CREATE INDEX ix_verdicts_queue ON verdicts (needs_review, computed_at);

CREATE INDEX ix_reviews_verdict ON reviews (verdict_id, created_at);

-- FR-EC-4: an appeal is resolved by a review; the student sees when.
ALTER TABLE appeals
    ADD COLUMN review_id   BIGINT       NULL AFTER status,
    ADD COLUMN resolved_at TIMESTAMP(6) NULL AFTER review_id,
    ADD CONSTRAINT fk_appeals_review FOREIGN KEY (review_id) REFERENCES reviews (id) ON DELETE SET NULL;
CREATE INDEX ix_appeals_status ON appeals (status, created_at);

-- FR-FR-3: blind double-marking lists answers a reviewer has not marked yet.
CREATE INDEX ix_marks_reviewer ON answer_marks (reviewer_id);
