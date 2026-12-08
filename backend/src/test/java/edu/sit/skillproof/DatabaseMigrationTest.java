package edu.sit.skillproof;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;

/** Flyway V1 creates every PRD table; V2 seeds the skill list; audit_log is append-only in the database. */
class DatabaseMigrationTest extends MySqlContainerTest {

    static final List<String> PRD_TABLES = List.of(
            "users", "consents", "skills", "skill_edges", "claims", "repositories", "evidence_items",
            "viva_sessions", "viva_questions", "viva_answers", "modify_tasks", "verdicts", "reviews",
            "appeals", "badges", "recheck_requests", "audit_log", "llm_calls");

    @Autowired
    JdbcTemplate jdbc;

    @Test
    void everyPrdTableAndTheDecisionTablesExist() {
        List<String> tables = jdbc.queryForList(
                "SELECT table_name FROM information_schema.tables WHERE table_schema = DATABASE()", String.class);

        assertThat(tables).containsAll(PRD_TABLES).contains("answer_marks", "jobs")
                .contains("github_connections", "repo_files", "documents");
    }

    @Test
    void everySkillHasAliasesForNormalisation() {
        Integer missing = jdbc.queryForObject("SELECT COUNT(*) FROM skills WHERE aliases IS NULL OR aliases = ''",
                Integer.class);

        assertThat(missing).isZero();
    }

    @Test
    void skillListIsSeededWithFiftySkills() {
        Integer count = jdbc.queryForObject("SELECT COUNT(*) FROM skills", Integer.class);

        assertThat(count).isEqualTo(50);
    }

    @Test
    void auditLogRejectsUpdatesAndDeletes() {
        jdbc.update("INSERT INTO audit_log (entity, action) VALUES ('test', 'INSERT_ONLY')");

        assertThatThrownBy(() -> jdbc.update("UPDATE audit_log SET action = 'EDITED' WHERE entity = 'test'"))
                .hasMessageContaining("append-only");
        assertThatThrownBy(() -> jdbc.update("DELETE FROM audit_log WHERE entity = 'test'"))
                .hasMessageContaining("append-only");
    }

    @Test
    void certificatesCannotBeStoredAboveEvidenceLevelOne() {
        jdbc.update("INSERT INTO users (pseudo_id, email, password_hash, role, name) "
                + "VALUES ('00000000-0000-0000-0000-000000000001', 'c@x.test', 'h', 'STUDENT', 'C')");
        jdbc.update("INSERT INTO claims (user_id, skill_id, claimed_level, raw_text) "
                + "SELECT u.id, s.id, 'BEGINNER', 'java' FROM users u, skills s "
                + "WHERE u.email = 'c@x.test' AND s.code = 'java'");

        assertThatThrownBy(() -> jdbc.update("INSERT INTO evidence_items (claim_id, type, file_path, level) "
                + "SELECT id, 'CERTIFICATE', 'cert.pdf', 2 FROM claims WHERE raw_text = 'java'"))
                .hasMessageContaining("ck_evidence_doc_level");
    }

    @Test
    void replacingEvidenceKeepsTheVivaThatUsedIt() {
        jdbc.update("INSERT INTO users (pseudo_id, email, password_hash, role, name) "
                + "VALUES ('00000000-0000-0000-0000-000000000002', 'v@x.test', 'h', 'STUDENT', 'V')");
        jdbc.update("INSERT INTO claims (user_id, skill_id, claimed_level, raw_text) "
                + "SELECT u.id, s.id, 'BEGINNER', 'viva-claim' FROM users u, skills s "
                + "WHERE u.email = 'v@x.test' AND s.code = 'python'");
        jdbc.update("INSERT INTO evidence_items (claim_id, type, file_path, level) "
                + "SELECT id, 'CODE', 'app.py', 2 FROM claims WHERE raw_text = 'viva-claim'");
        jdbc.update("INSERT INTO viva_sessions (user_id, claim_id, mode, status, started_at) "
                + "SELECT user_id, id, 'ASSESSED', 'READY', NOW(6) FROM claims WHERE raw_text = 'viva-claim'");
        jdbc.update("INSERT INTO viva_questions (session_id, position, evidence_item_id, snippet_hash, file_path, "
                + "line_start, line_end, snippet_text, prompt_text, rubric_json, time_limit_s) "
                + "SELECT v.id, 1, e.id, REPEAT('a', 64), 'app.py', 1, 2, 'x = 1', 'Why?', '{}', 180 "
                + "FROM viva_sessions v JOIN evidence_items e ON e.claim_id = v.claim_id "
                + "JOIN claims c ON c.id = v.claim_id WHERE c.raw_text = 'viva-claim'");

        jdbc.update("DELETE e FROM evidence_items e JOIN claims c ON c.id = e.claim_id WHERE c.raw_text = 'viva-claim'");

        assertThat(jdbc.queryForList("SELECT q.evidence_item_id FROM viva_questions q "
                + "JOIN viva_sessions v ON v.id = q.session_id JOIN claims c ON c.id = v.claim_id "
                + "WHERE c.raw_text = 'viva-claim'")).hasSize(1).allMatch(row -> row.get("evidence_item_id") == null);
    }

    @Test
    void anAnswerCanOnlyBeGivenOncePerQuestion() {
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM information_schema.table_constraints "
                + "WHERE table_schema = DATABASE() AND constraint_name IN ('uq_answers_question', 'uq_modify_session', "
                + "'uq_questions_position')", Integer.class)).isEqualTo(3);
    }
}
