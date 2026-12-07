package edu.sit.skillproof.consent;

import edu.sit.skillproof.audit.AuditService;
import edu.sit.skillproof.common.ApiExceptionHandler.ApiException;
import edu.sit.skillproof.config.AppProperties;
import java.time.Clock;
import java.time.Instant;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Consent before any data collection (FR-AC-2, NFR-1). Every GitHub or evidence endpoint
 * must call {@link #requireActiveConsent(long)} before it does anything else.
 */
@Service
public class ConsentService {

    private final ConsentRepository consents;
    private final AppProperties properties;
    private final AuditService audit;
    private final Clock clock;

    public ConsentService(ConsentRepository consents, AppProperties properties, AuditService audit, Clock clock) {
        this.consents = consents;
        this.properties = properties;
        this.audit = audit;
        this.clock = clock;
    }

    public String currentVersion() {
        return properties.consent().version();
    }

    public String currentScope() {
        return properties.consent().scope();
    }

    @Transactional(readOnly = true)
    public boolean hasActiveConsent(long userId) {
        return consents.findFirstByUserIdOrderByGrantedAtDesc(userId)
                .map(c -> c.isActiveFor(currentVersion()))
                .orElse(false);
    }

    /** Throws 403 "consent-required" unless the user has granted the current consent version. */
    @Transactional(readOnly = true)
    public void requireActiveConsent(long userId) {
        if (!hasActiveConsent(userId)) {
            throw new ApiException(HttpStatus.FORBIDDEN, "consent-required", "Consent required",
                    "Grant consent version " + currentVersion() + " before connecting GitHub or adding evidence.");
        }
    }

    @Transactional
    public Consent grant(long userId, String actorPseudoId, String version) {
        if (!currentVersion().equals(version)) {
            throw new ApiException(HttpStatus.CONFLICT, "consent-version-mismatch", "Consent text changed",
                    "The consent text is now version " + currentVersion() + ". Read it again and accept that version.");
        }
        revokeOpenGrants(userId);
        Consent consent = consents.save(new Consent(userId, version, currentScope(), Instant.now(clock)));
        audit.record(actorPseudoId, "consent", consent.getId(), "GRANT", null,
                Map.of("version", version, "scope", currentScope()));
        return consent;
    }

    @Transactional
    public void revoke(long userId, String actorPseudoId) {
        int revoked = revokeOpenGrants(userId);
        if (revoked > 0) {
            audit.record(actorPseudoId, "consent", userId, "REVOKE", Map.of("active", true), Map.of("active", false));
        }
    }

    private int revokeOpenGrants(long userId) {
        Instant now = Instant.now(clock);
        var open = consents.findByUserIdAndRevokedAtIsNull(userId);
        open.forEach(c -> c.revoke(now));
        return open.size();
    }
}
