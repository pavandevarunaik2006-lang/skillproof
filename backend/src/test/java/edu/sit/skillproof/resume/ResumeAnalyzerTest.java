package edu.sit.skillproof.resume;

import static org.assertj.core.api.Assertions.assertThat;

import edu.sit.skillproof.resume.ResumeAnalyzer.Found;
import edu.sit.skillproof.resume.ResumeAnalyzer.Result;
import edu.sit.skillproof.resume.ResumeAnalyzer.SkillTerms;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

/** D63: which catalogue skills a resume names, and whether only in a skills list. */
class ResumeAnalyzerTest {

    static final List<SkillTerms> CATALOGUE = List.of(
            new SkillTerms("java", "Java", "Languages", List.of("Java", "core java")),
            new SkillTerms("javascript", "JavaScript", "Languages", List.of("JavaScript", "js")),
            new SkillTerms("c", "C", "Languages", List.of("C", "c programming")),
            new SkillTerms("cpp", "C++", "Languages", List.of("C++")),
            new SkillTerms("go", "Go", "Languages", List.of("Go", "golang")),
            new SkillTerms("sql", "SQL", "Data", List.of("SQL")),
            new SkillTerms("mysql", "MySQL", "Data", List.of("MySQL")),
            new SkillTerms("spring-boot", "Spring Boot", "Backend", List.of("Spring Boot")),
            new SkillTerms("git", "Git", "Tools", List.of("Git", "github")),
            new SkillTerms("nextjs", "Next.js", "Frontend", List.of("Next.js")));

    static List<String> codes(String text) {
        return ResumeAnalyzer.analyse(text, CATALOGUE).skills().stream().map(Found::code).toList();
    }

    @ParameterizedTest(name = "{0}")
    @CsvSource(delimiter = '|', value = {
        "Java is not JavaScript                  | Built a Java service                     | java",
        "JavaScript found on its own             | Wrote JavaScript widgets                 | javascript",
        "C++ is not C                            | Optimised a C++ solver                   | cpp",
        "C as a language                         | Wrote a shell in C for the OS lab        | c",
        "an initial is not C                     | Mentor: A. C. Kumar                      | ''",
        "go in a sentence is not Go              | Helped teams go live sooner              | ''",
        "Go with its own case                    | Wrote a Go CLI                           | go",
        "aliases count                           | Shipped a golang worker                  | go",
        "MySQL is not SQL                        | Tuned MySQL indexes                      | mysql",
        "words may span spaces                   | Spring   Boot REST service               | spring-boot",
        "the GitHub alias still counts as Git    | Reviewed pull requests on GitHub         | git",
        "a name with a dot                       | Rebuilt the site in Next.js.             | nextjs",
        "lower-case short alias is case-exact    | used JS bundlers                         | ''",
        "a web address is not a skill            | https://github.com/asha/java-notes       | ''",
        "a profile link is not Git               | github.com/asha                          | ''",
    })
    void findsWholeTermsOnly(String why, String text, String expected) {
        List<String> want = expected.isEmpty() ? List.of() : List.of(expected.split(","));
        assertThat(codes(text)).as(why).containsExactlyInAnyOrderElementsOf(want);
    }

    @Test
    void separatesSkillsListsFromWorkLines() {
        String resume = """
                Technical skills: Java, SQL, Git
                Projects
                Library system: a Spring Boot API over MySQL with Java, cutting search time by 40%
                """;
        Result result = ResumeAnalyzer.analyse(resume, CATALOGUE);

        Found java = result.skills().stream().filter(f -> f.code().equals("java")).findFirst().orElseThrow();
        assertThat(java.mentions()).isEqualTo(2);
        assertThat(java.inContext()).isTrue();
        assertThat(java.excerpt()).startsWith("Library system");

        Found sql = result.skills().stream().filter(f -> f.code().equals("sql")).findFirst().orElseThrow();
        assertThat(sql.inContext()).as("SQL is only in the skills list").isFalse();
        assertThat(sql.excerpt()).startsWith("Technical skills");

        assertThat(result.quantifiedLines()).isEqualTo(1);
    }

    @ParameterizedTest(name = "{0}")
    @CsvSource(delimiter = '|', value = {
        "a skills heading                    | Skills: Java                                   | true",
        "bare skill names                    | Java, SQL and Git                              | true",
        "names with bullets and a label      | • Backend: Java / Spring Boot                  | true",
        "a work line with one skill          | Built the billing service in Java              | false",
        "a work line with several skills     | Library system in Spring Boot over MySQL       | false",
        "a line with no skills               | Captain of the cricket team                    | false",
    })
    void listLines(String why, String line, boolean expected) {
        List<java.util.regex.Pattern> patterns = CATALOGUE.stream().map(ResumeAnalyzer::patternFor).toList();
        assertThat(ResumeAnalyzer.isListLine(line, patterns)).as(why).isEqualTo(expected);
    }

    @Test
    void countsWordsAndGitHubLinks() {
        Result result = ResumeAnalyzer.analyse("Asha\ngithub.com/asha  portfolio", CATALOGUE);
        assertThat(result.words()).isEqualTo(3);
        assertThat(result.githubLinked()).isTrue();
        assertThat(ResumeAnalyzer.analyse("", CATALOGUE).words()).isZero();
    }

    @Test
    void cutsLongExcerpts() {
        String line = "Built a Java " + "x".repeat(400);
        Found java = ResumeAnalyzer.analyse(line, CATALOGUE).skills().get(0);
        assertThat(java.excerpt()).hasSize(ResumeAnalyzer.EXCERPT_CHARS).endsWith("…");
    }
}
