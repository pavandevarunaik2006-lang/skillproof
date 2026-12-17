package edu.sit.skillproof.taskbridge;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

import org.junit.jupiter.api.Test;

/**
 * M4 metric (PRD milestones): at least 3 tested challenges per target role. A role can only reach
 * that if at least 3 of its skills have a sandbox language, so the seed file is checked here.
 */
class RoleChallengeCoverageTest {

    private static final Path ROLES = Path.of("..", "seed", "role_profiles.csv");

    @Test
    void everySeededRoleHasAtLeastThreeTestableSkills() throws IOException {
        List<String[]> rows = Files.readAllLines(ROLES).stream().skip(1).filter(l -> !l.isBlank())
                .map(l -> l.split(",")).toList();
        Map<String, Long> testable = rows.stream()
                .filter(r -> ChallengeLanguage.forSkill(r[3], r[2]) != null)
                .collect(Collectors.groupingBy(r -> r[0], Collectors.counting()));
        List<String> roles = rows.stream().map(r -> r[0]).distinct().toList();

        assertThat(roles).hasSize(4);
        roles.forEach(role -> assertThat(testable.getOrDefault(role, 0L)).as(role).isGreaterThanOrEqualTo(3));
    }
}
