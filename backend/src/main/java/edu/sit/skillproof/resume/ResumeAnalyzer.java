package edu.sit.skillproof.resume;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Finds catalogue skills in resume text (D63). Pure and deterministic: no LLM, nothing stored.
 * A resume is the student's own statement, so this only says where a skill is written, never
 * how well it is known; verdicts still come only from evidence.
 */
public final class ResumeAnalyzer {

    /** A skill and the words that name it (its name and aliases). */
    public record SkillTerms(String code, String name, String category, List<String> terms) {
    }

    /**
     * One skill found in the resume. inContext is true when it appears on a line that describes work
     * (a project or job line), not only in a list of skills.
     */
    public record Found(String code, String name, String category, int mentions, boolean inContext, String excerpt) {
    }

    public record Result(int words, boolean githubLinked, int quantifiedLines, List<Found> skills) {
    }

    /** After the skill names are removed, a skills list has at most this many words left. */
    static final int LIST_LINE_OTHER_WORDS = 2;
    static final int EXCERPT_CHARS = 180;

    private static final Pattern LIST_HEADING = Pattern.compile(
            "^\\s*(technical\\s+)?(skills|technologies|tools|languages|tech\\s+stack)\\b.*", Pattern.CASE_INSENSITIVE);
    private static final Pattern QUANTIFIED = Pattern.compile(
            "\\d+(\\.\\d+)?\\s?(%|x\\b|\\+|k\\b|users|students|requests|ms\\b|seconds|hours|times)",
            Pattern.CASE_INSENSITIVE);

    /** Web addresses are links, not statements about a skill ("github.com/asha" is not Git). */
    private static final Pattern LINK = Pattern.compile(
            "(?i)(https?://)?(www\\.)?[a-z0-9-]+(\\.[a-z0-9-]+)*\\.(com|org|io|dev|in|net|me|app)(/\\S*)?");

    private ResumeAnalyzer() {
    }

    public static Result analyse(String text, List<SkillTerms> catalogue) {
        String[] lines = LINK.matcher(text).replaceAll(" ").split("\\n");
        Map<SkillTerms, Pattern> patterns = new LinkedHashMap<>();
        for (SkillTerms skill : catalogue) {
            patterns.put(skill, patternFor(skill));
        }

        // Lines that only list skills, told apart from lines that describe work.
        boolean[] listLine = new boolean[lines.length];
        for (int i = 0; i < lines.length; i++) {
            listLine[i] = isListLine(lines[i], patterns.values());
        }

        List<Found> found = new ArrayList<>();
        for (SkillTerms skill : catalogue) {
            Pattern pattern = patterns.get(skill);
            int mentions = 0;
            String contextLine = null;
            String anyLine = null;
            for (int i = 0; i < lines.length; i++) {
                Matcher m = pattern.matcher(lines[i]);
                int here = 0;
                while (m.find()) {
                    here++;
                }
                if (here == 0) {
                    continue;
                }
                mentions += here;
                if (anyLine == null) {
                    anyLine = lines[i];
                }
                if (contextLine == null && !listLine[i]) {
                    contextLine = lines[i];
                }
            }
            if (mentions > 0) {
                String line = contextLine != null ? contextLine : anyLine;
                found.add(new Found(skill.code(), skill.name(), skill.category(), mentions, contextLine != null,
                        excerpt(line)));
            }
        }

        int quantified = 0;
        for (String line : lines) {
            if (QUANTIFIED.matcher(line).find()) {
                quantified++;
            }
        }
        String trimmed = text.strip();
        int words = trimmed.isEmpty() ? 0 : trimmed.split("\\s+").length;
        boolean github = text.toLowerCase().contains("github.com/");
        return new Result(words, github, quantified, found);
    }

    /** A skills heading, or a line that is little more than skill names and separators. */
    static boolean isListLine(String line, java.util.Collection<Pattern> skillPatterns) {
        if (LIST_HEADING.matcher(line).matches()) {
            return true;
        }
        String rest = line;
        boolean namedAny = false;
        for (Pattern p : skillPatterns) {
            Matcher m = p.matcher(rest);
            if (m.find()) {
                namedAny = true;
                rest = m.replaceAll(" ");
            }
        }
        if (!namedAny) {
            return false;
        }
        String words = rest.replaceAll("(?i)\\b(and|or)\\b", " ").replaceAll("[^A-Za-z0-9]+", " ").strip();
        return words.isEmpty() || words.split(" ").length <= LIST_LINE_OTHER_WORDS;
    }

    /**
     * Whole-word match on any of the skill's terms. Terms of one or two characters ("C", "Go", "js")
     * match only with the same letter case, so "go" in a sentence or "c" in a word is not counted.
     */
    static Pattern patternFor(SkillTerms skill) {
        List<String> parts = new ArrayList<>();
        for (String term : skill.terms()) {
            String t = term.strip();
            if (t.isEmpty()) {
                continue;
            }
            String body = Pattern.quote(t).replace(" ", "\\E\\s+\\Q");
            if (t.length() <= 2) {
                // A lone letter must not be an initial ("C. Kumar") or part of C++ / C#.
                String after = t.length() == 1 ? "(?![A-Za-z0-9+#.])" : "(?![A-Za-z0-9+#])";
                parts.add("(?-i:" + body + ")" + after);
            } else {
                parts.add(body + "(?![A-Za-z0-9+#])");
            }
        }
        String joined = "(?<![A-Za-z0-9+#.])(?:" + String.join("|", parts) + ")";
        return Pattern.compile(joined, Pattern.CASE_INSENSITIVE);
    }

    private static String excerpt(String line) {
        String s = line.strip().replaceAll("\\s+", " ");
        return s.length() <= EXCERPT_CHARS ? s : s.substring(0, EXCERPT_CHARS - 1) + "…";
    }
}
