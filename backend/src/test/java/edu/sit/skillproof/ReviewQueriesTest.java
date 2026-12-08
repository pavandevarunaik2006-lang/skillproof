package edu.sit.skillproof;

import static org.assertj.core.api.Assertions.assertThat;

import edu.sit.skillproof.review.AnswerMarkRepository;
import edu.sit.skillproof.scoring.Verdict;
import edu.sit.skillproof.scoring.VerdictRepository;
import edu.sit.skillproof.viva.VivaAnswer;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.PageRequest;
import org.springframework.jdbc.core.JdbcTemplate;

/**
 * M3 queries and cascades against real MySQL: the review queue, the marking pool, verdict JSON columns
 * and FR-AC-3 deletion. Each test uses its own user so the shared container stays consistent.
 */
class ReviewQueriesTest extends MySqlContainerTest {

    @Autowired
    JdbcTemplate jdbc;
    @Autowired
    VerdictRepository verdicts;
    @Autowired
    AnswerMarkRepository marks;

    @Test
    void theQueueHoldsOnlyTheLatestFlaggedVerdictOfEachClaim() {
        long claim = claim("queue");
        long old = verdict(claim, true, "2026-12-01 10:00:00");
        long latest = verdict(claim, true, "2026-12-02 10:00:00");
        long otherClaim = claim("queue-2");
        verdict(otherClaim, true, "2026-12-01 09:00:00");
        verdict(otherClaim, false, "2026-12-03 09:00:00");

        List<Long> ids = verdicts.findLatestNeedingReview().stream().map(Verdict::getId).toList();

        assertThat(ids).contains(latest).doesNotContain(old);
        assertThat(verdicts.findById(latest).orElseThrow().getReasons()).contains("F1_WIDE_INTERVAL");
    }

    @Test
    void theMarkingPoolSkipsPracticeMarkedAndFullAnswers() {
        long claim = claim("marking");
        long assessed = answer(claim, "ASSESSED", "a1");
        long practice = answer(claim, "PRACTICE", "a2");
        long full = answer(claim, "ASSESSED", "a3");
        long reviewerA = user("ra", "FACULTY");
        long reviewerB = user("rb", "FACULTY");
        jdbc.update("INSERT INTO answer_marks (answer_id, reviewer_id, score) VALUES (?, ?, 2), (?, ?, 3)",
                full, reviewerA, full, reviewerB);

        List<Long> pool = marks.findMarkable(user("rc", "FACULTY"), 2, PageRequest.of(0, 100)).stream()
                .map(VivaAnswer::getId).toList();

        assertThat(pool).contains(assessed).doesNotContain(practice, full);
        assertThat(marks.countAnswersWithMarks(2)).isGreaterThanOrEqualTo(1);
    }

    @Test
    void deletingTheUserRemovesEveryStudentRow() {
        long claim = claim("delete-me");
        long userId = jdbc.queryForObject("SELECT user_id FROM claims WHERE id = ?", Long.class, claim);
        long verdict = verdict(claim, true, "2026-12-01 10:00:00");
        answer(claim, "ASSESSED", "gone");
        jdbc.update("INSERT INTO appeals (verdict_id, user_id, reason) VALUES (?, ?, 'please look again')",
                verdict, userId);

        jdbc.update("DELETE FROM users WHERE id = ?", userId);

        for (String table : List.of("claims", "viva_sessions", "appeals")) {
            assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM " + table + " WHERE user_id = ?", Integer.class,
                    userId)).as(table).isZero();
        }
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM verdicts WHERE claim_id = ?", Integer.class, claim))
                .isZero();
    }

    private long user(String name, String role) {
        jdbc.update("INSERT INTO users (pseudo_id, email, password_hash, role, name) VALUES (UUID(), ?, 'h', ?, ?)",
                name + "@m3.test", role, name);
        return jdbc.queryForObject("SELECT id FROM users WHERE email = ?", Long.class, name + "@m3.test");
    }

    private long claim(String name) {
        long userId = user(name, "STUDENT");
        jdbc.update("INSERT INTO claims (user_id, skill_id, claimed_level, raw_text, analyzed_at) "
                + "SELECT ?, id, 'BEGINNER', ?, NOW(6) FROM skills WHERE code = 'python'", userId, name);
        return jdbc.queryForObject("SELECT id FROM claims WHERE raw_text = ?", Long.class, name);
    }

    private long verdict(long claimId, boolean needsReview, String at) {
        jdbc.update("INSERT INTO verdicts (claim_id, state, point_estimate, ci_low, ci_high, threshold, ladder_level, "
                + "needs_review, reasons, observations, inputs_hash, rules_version, computed_at) VALUES "
                + "(?, 'WEAK', 0.5, 0.1, 0.9, 0.50, 3, ?, '[\"R3_INTERVAL_BELOW_THRESHOLD\",\"F1_WIDE_INTERVAL\"]', "
                + "'[]', REPEAT('a', 64), 'rules-v1', ?)", claimId, needsReview, at);
        return jdbc.queryForObject("SELECT MAX(id) FROM verdicts WHERE claim_id = ?", Long.class, claimId);
    }

    private long answer(long claimId, String mode, String text) {
        jdbc.update("INSERT INTO viva_sessions (user_id, claim_id, mode, status, started_at, finished_at) "
                + "SELECT user_id, id, ?, 'FINISHED', NOW(6), NOW(6) FROM claims WHERE id = ?", mode, claimId);
        long session = jdbc.queryForObject("SELECT MAX(id) FROM viva_sessions WHERE claim_id = ?", Long.class, claimId);
        jdbc.update("INSERT INTO viva_questions (session_id, position, snippet_hash, file_path, prompt_text, "
                + "rubric_json) VALUES (?, 0, REPEAT('b', 64), 'app.py', 'Why?', '{}')", session);
        long question = jdbc.queryForObject("SELECT MAX(id) FROM viva_questions WHERE session_id = ?", Long.class,
                session);
        jdbc.update("INSERT INTO viva_answers (question_id, answer_text, submitted_at, grade_status, llm_score) "
                + "VALUES (?, ?, NOW(6), 'GRADED', 2)", question, text);
        return jdbc.queryForObject("SELECT id FROM viva_answers WHERE question_id = ?", Long.class, question);
    }
}
