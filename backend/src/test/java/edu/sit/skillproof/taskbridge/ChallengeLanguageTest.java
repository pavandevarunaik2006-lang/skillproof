package edu.sit.skillproof.taskbridge;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

class ChallengeLanguageTest {

    @ParameterizedTest(name = "{0} for a {1} role -> {2}")
    @CsvSource(nullValues = "-", value = {
            "java,            node,   java",     // tied to its own language whatever the role
            "oop,             python, java",
            "sql,             java,   python",   // SQL runs through Python's sqlite3
            "javascript,      java,   node",
            "pytest,          node,   python",
            "data-structures, java,   java",     // neutral: the role's language
            "algorithms,      node,   node",
            "recursion,       -,      python",   // neutral without a role: Python
            "react,           node,   -",        // needs a browser or framework the sandbox lacks
            "docker,          java,   -",
            "pandas,          python, -",        // not installed in the runner image
    })
    void languageForSkill(String skill, String role, String expected) {
        assertThat(ChallengeLanguage.forSkill(skill, role)).isEqualTo(expected);
    }
}
