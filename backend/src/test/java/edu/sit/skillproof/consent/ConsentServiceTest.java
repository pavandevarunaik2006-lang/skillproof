package edu.sit.skillproof.consent;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import edu.sit.skillproof.audit.AuditService;
import edu.sit.skillproof.common.ApiExceptionHandler.ApiException;
import edu.sit.skillproof.config.AppProperties;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import java.util.stream.Stream;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;

@ExtendWith(MockitoExtension.class)
class ConsentServiceTest {

    static final String CURRENT = "2026-12-v1";
    static final Instant NOW = Instant.parse("2026-12-08T10:00:00Z");

    @Mock
    ConsentRepository repository;

    @Mock
    AuditService audit;

    ConsentService service;

    @BeforeEach
    void setUp() {
        AppProperties properties = new AppProperties(null, null,
                new AppProperties.Consent(CURRENT, "github-read,code-analysis"), null);
        service = new ConsentService(repository, properties, audit, Clock.fixed(NOW, ZoneOffset.UTC));
    }

    static Stream<Arguments> latestConsentCases() {
        Consent current = new Consent(1L, CURRENT, "scope", NOW);
        Consent old = new Consent(1L, "2026-01-v0", "scope", NOW);
        Consent revoked = new Consent(1L, CURRENT, "scope", NOW);
        revoked.revoke(NOW);
        return Stream.of(
                Arguments.of("no consent ever", Optional.empty(), false),
                Arguments.of("current version, active", Optional.of(current), true),
                Arguments.of("older consent version", Optional.of(old), false),
                Arguments.of("current version, revoked", Optional.of(revoked), false));
    }

    @ParameterizedTest(name = "{0} -> allowed={2}")
    @MethodSource("latestConsentCases")
    void gitHubAccessNeedsActiveConsentForTheCurrentVersion(String label, Optional<Consent> latest, boolean allowed) {
        when(repository.findFirstByUserIdOrderByGrantedAtDesc(1L)).thenReturn(latest);

        assertThat(service.hasActiveConsent(1L)).isEqualTo(allowed);
        if (allowed) {
            assertThatCode(() -> service.requireActiveConsent(1L)).doesNotThrowAnyException();
        } else {
            assertThatThrownBy(() -> service.requireActiveConsent(1L))
                    .isInstanceOf(ApiException.class)
                    .satisfies(e -> {
                        ApiException api = (ApiException) e;
                        assertThat(api.getStatus()).isEqualTo(HttpStatus.FORBIDDEN);
                        assertThat(api.getProblemType()).isEqualTo("consent-required");
                    });
        }
    }

    @Test
    void grantStoresVersionScopeAndTimestampAndAudits() {
        when(repository.findByUserIdAndRevokedAtIsNull(1L)).thenReturn(List.of());
        when(repository.save(any(Consent.class))).thenAnswer(inv -> inv.getArgument(0));

        Consent consent = service.grant(1L, "pseudo-1", CURRENT);

        assertThat(consent.getVersion()).isEqualTo(CURRENT);
        assertThat(consent.getScope()).isEqualTo("github-read,code-analysis");
        assertThat(consent.getGrantedAt()).isEqualTo(NOW);
        verify(audit).record(eq("pseudo-1"), eq("consent"), any(), eq("GRANT"), eq(null), any());
    }

    @Test
    void grantForAStaleVersionIsRejected() {
        assertThatThrownBy(() -> service.grant(1L, "pseudo-1", "2026-01-v0"))
                .isInstanceOf(ApiException.class)
                .extracting(e -> ((ApiException) e).getStatus())
                .isEqualTo(HttpStatus.CONFLICT);
        verify(repository, never()).save(any());
    }

    @Test
    void revokeClosesOpenGrants() {
        Consent open = new Consent(1L, CURRENT, "scope", NOW);
        when(repository.findByUserIdAndRevokedAtIsNull(1L)).thenReturn(List.of(open));

        service.revoke(1L, "pseudo-1");

        assertThat(open.getRevokedAt()).isEqualTo(NOW);
        verify(audit).record(eq("pseudo-1"), eq("consent"), eq(1L), eq("REVOKE"), any(), any());
    }
}
