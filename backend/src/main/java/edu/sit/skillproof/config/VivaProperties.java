package edu.sit.skillproof.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * CodeViva settings (FR-CV-1, FR-CV-2). Values live in application.yml, not code, so they can
 * be tuned after the pilot.
 *
 * @param questionTimeLimitS seconds per question (PRD default 3 minutes)
 * @param lateGraceS         network allowance before an answer counts as late
 * @param minQuestions       fewer valid questions than this and the session cannot start
 * @param maxQuestions       questions per session
 * @param maxSnippets        evidence snippets questions are drawn from
 * @param recheckQuestions   questions in a LiveProof re-check (FR-LP-2: a 5-7 minute viva)
 * @param recheckQuestionTimeLimitS seconds per re-check question
 */
@ConfigurationProperties(prefix = "skillproof.viva")
public record VivaProperties(int questionTimeLimitS, int lateGraceS, int minQuestions, int maxQuestions,
                             int maxSnippets, int recheckQuestions, int recheckQuestionTimeLimitS) {
}
