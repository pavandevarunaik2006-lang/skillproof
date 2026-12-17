package edu.sit.skillproof.taskbridge;

import java.util.Map;
import java.util.Set;

/**
 * Which sandbox language a skill's practice challenges use (FR-TB-2). The sandbox runs Python
 * with pytest, Node with node:test and Java with JUnit, and nothing else (D37), so skills that
 * need a framework, a browser or a server have no tested challenge yet and show none.
 */
public final class ChallengeLanguage {

    /** Skills tied to one language, whatever the role. SQL runs through Python's built-in sqlite3. */
    static final Map<String, String> FIXED = Map.ofEntries(
            Map.entry("java", "java"), Map.entry("oop", "java"), Map.entry("junit", "java"),
            Map.entry("python", "python"), Map.entry("pytest", "python"),
            Map.entry("sql", "python"), Map.entry("db-design", "python"), Map.entry("mysql", "python"),
            Map.entry("postgresql", "python"), Map.entry("transactions", "python"),
            Map.entry("javascript", "node"), Map.entry("typescript", "node"), Map.entry("nodejs", "node"),
            Map.entry("jest", "node"));

    /** Language-neutral skills: practised in the role's language. */
    static final Set<String> NEUTRAL = Set.of("data-structures", "algorithms", "recursion", "unit-testing");

    private ChallengeLanguage() {
    }

    /** The language for this skill (neutral skills: the role's, else Python), or null when none can exist. */
    public static String forSkill(String skillCode, String roleLanguage) {
        String fixed = FIXED.get(skillCode);
        if (fixed != null) {
            return fixed;
        }
        if (!NEUTRAL.contains(skillCode)) {
            return null;
        }
        return roleLanguage == null ? "python" : roleLanguage;
    }
}
