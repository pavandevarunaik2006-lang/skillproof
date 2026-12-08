package edu.sit.skillproof.scoring;

import java.math.BigDecimal;
import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * Verdict thresholds and flags (PRD "Verdict computation", D1). Kept in config so the pilot can
 * retune them; {@code rulesVersion} changes whenever they do, so stored verdicts stay explainable (NFR-7).
 */
@ConfigurationProperties(prefix = "skillproof.scoring")
public record ScoringProperties(String rulesVersion, BigDecimal beginner, BigDecimal intermediate,
                                BigDecimal advanced, BigDecimal maxIntervalWidth, double credibleMass) {
}
