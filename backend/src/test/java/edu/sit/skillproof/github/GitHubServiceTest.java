package edu.sit.skillproof.github;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import edu.sit.skillproof.audit.AuditService;
import edu.sit.skillproof.common.ApiExceptionHandler.ApiException;
import edu.sit.skillproof.config.AppProperties;
import edu.sit.skillproof.config.IntakeProperties;
import edu.sit.skillproof.consent.ConsentService;
import edu.sit.skillproof.github.GitHubApi.GitHubUser;
import edu.sit.skillproof.github.GitHubApi.TokenGrant;
import edu.sit.skillproof.intake.TestIntake;
import edu.sit.skillproof.intake.TokenCipher;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.http.HttpStatus;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

/** FR-EV-1, FR-AC-2, NFR-3. */
class GitHubServiceTest {

    static final Instant NOW = Instant.parse("2026-12-08T10:00:00Z");
    static final long USER = 7;

    GitHubApi api = mock(GitHubApi.class);
    GitHubConnectionRepository connections = mock(GitHubConnectionRepository.class);
    ConsentService consents = mock(ConsentService.class);
    AuditService audit = mock(AuditService.class);
    TokenCipher cipher = new TokenCipher(TestIntake.KEY);
    Clock clock = Clock.fixed(NOW, ZoneOffset.UTC);
    AppProperties app = new AppProperties(new AppProperties.Jwt("secret-that-is-at-least-32-characters!!", 60, "t"),
            null, null, null);
    GitHubService service;

    @BeforeEach
    void setUp() {
        service = service(TestIntake.properties());
    }

    GitHubService service(IntakeProperties properties) {
        return new GitHubService(api, connections, cipher, consents, audit, properties, app,
                new TransactionTemplate(mock(PlatformTransactionManager.class)), clock);
    }

    String stateFromStart() {
        String url = service.start(USER).authorizeUrl();
        return URLDecoder.decode(url.substring(url.indexOf("state=") + 6), StandardCharsets.UTF_8);
    }

    @Test
    void startNeedsConsentFirst() {
        doThrow(new ApiException(HttpStatus.FORBIDDEN, "consent-required", "t", "d"))
                .when(consents).requireActiveConsent(USER);

        assertThatThrownBy(() -> service.start(USER)).hasMessage("d");
        verifyNoInteractions(api);
    }

    @Test
    void startNeedsAConfiguredApp() {
        assertThatThrownBy(() -> service(TestIntake.unconfiguredGitHub()).start(USER))
                .isInstanceOfSatisfying(ApiException.class, e -> assertThat(e.getProblemType()).isEqualTo("github-not-configured"));
    }

    @Test
    void startLinksPointAtTheAppInstallAndAuthorizePages() {
        GitHubService.StartLinks links = service.start(USER);

        assertThat(links.installUrl()).startsWith("https://github.test/apps/skillproof-test/installations/new?state=");
        assertThat(links.authorizeUrl()).startsWith("https://github.test/login/oauth/authorize?client_id=client-id&state=");
    }

    @Test
    void completingSignInStoresOnlyEncryptedTokens() {
        when(api.exchangeCode("code-1")).thenReturn(new TokenGrant("ghu_access", 28_800L, "ghr_refresh", 15_000_000L));
        when(api.currentUser("ghu_access")).thenReturn(new GitHubUser(42, "student42"));
        when(connections.findByUserId(USER)).thenReturn(Optional.empty());

        service.completeSignIn(USER, "pseudo-1", "code-1", stateFromStart());

        ArgumentCaptor<GitHubConnection> saved = ArgumentCaptor.forClass(GitHubConnection.class);
        verify(connections).save(saved.capture());
        GitHubConnection c = saved.getValue();
        assertThat(c.getGithubLogin()).isEqualTo("student42");
        assertThat(c.getAccessTokenEnc()).doesNotContain("ghu_access");
        assertThat(cipher.decrypt(c.getAccessTokenEnc())).isEqualTo("ghu_access");
        assertThat(cipher.decrypt(c.getRefreshTokenEnc())).isEqualTo("ghr_refresh");
        assertThat(c.getAccessTokenExpiresAt()).isEqualTo(NOW.plusSeconds(28_800));
        verify(audit).record(eq("pseudo-1"), eq("github_connection"), eq(USER), eq("CONNECT"), any(), any());
    }

    @Test
    void aStateFromAnotherStudentIsRejectedBeforeCallingGitHub() {
        String state = stateFromStart();

        assertThatThrownBy(() -> service.completeSignIn(USER + 1, "p", "code", state))
                .isInstanceOfSatisfying(ApiException.class, e -> assertThat(e.getProblemType()).isEqualTo("github-state-invalid"));
        verify(api, never()).exchangeCode(any());
    }

    GitHubConnection connection(Instant accessExpiry, String refresh, Instant refreshExpiry) {
        GitHubConnection c = new GitHubConnection(USER);
        c.update(42, "student42");
        c.storeTokens(cipher.encrypt("ghu_current"), accessExpiry, refresh == null ? null : cipher.encrypt(refresh),
                refreshExpiry);
        return c;
    }

    @Test
    void aValidTokenIsReturnedWithoutRefreshing() {
        when(connections.findByUserId(USER)).thenReturn(Optional.of(connection(NOW.plusSeconds(3600), "ghr", null)));

        assertThat(service.accessToken(USER)).isEqualTo("ghu_current");
        verify(api, never()).refresh(any());
    }

    @Test
    void tokensThatDoNotExpireAreUsedAsIs() {
        when(connections.findByUserId(USER)).thenReturn(Optional.of(connection(null, null, null)));

        assertThat(service.accessToken(USER)).isEqualTo("ghu_current");
    }

    @Test
    void anExpiringTokenIsRefreshedAndStored() {
        GitHubConnection c = connection(NOW.plusSeconds(30), "ghr_old", NOW.plusSeconds(86_400));
        when(connections.findByUserId(USER)).thenReturn(Optional.of(c));
        when(api.refresh("ghr_old")).thenReturn(new TokenGrant("ghu_new", 28_800L, "ghr_new", 15_000_000L));

        assertThat(service.accessToken(USER)).isEqualTo("ghu_new");
        assertThat(cipher.decrypt(c.getAccessTokenEnc())).isEqualTo("ghu_new");
        verify(connections).save(c);
    }

    @Test
    void anExpiredRefreshTokenAsksTheStudentToReconnect() {
        when(connections.findByUserId(USER)).thenReturn(Optional.of(
                connection(NOW.minusSeconds(10), "ghr_old", NOW.minusSeconds(1))));

        assertThatThrownBy(() -> service.accessToken(USER))
                .isInstanceOfSatisfying(ApiException.class, e -> assertThat(e.getProblemType()).isEqualTo("github-reconnect"));
    }

    @Test
    void noConnectionMeansConnectFirst() {
        when(connections.findByUserId(anyLong())).thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.accessToken(USER))
                .isInstanceOfSatisfying(ApiException.class, e -> assertThat(e.getProblemType()).isEqualTo("github-not-connected"));
    }

    @Test
    void authorEmailsAddGitHubNoreplyAddresses() {
        when(connections.findByUserId(USER)).thenReturn(Optional.of(connection(null, null, null)));
        when(api.verifiedEmails("tok")).thenReturn(List.of("me@college.edu"));

        assertThat(service.authorEmails(USER, "tok")).containsExactly("me@college.edu",
                "42+student42@users.noreply.github.com", "student42@users.noreply.github.com");
    }

    @Test
    void disconnectDeletesAndAuditsOnlyWhenConnected() {
        when(connections.findByUserId(USER)).thenReturn(Optional.empty());
        service.disconnect(USER, "p");
        verify(connections, never()).deleteByUserId(USER);

        when(connections.findByUserId(USER)).thenReturn(Optional.of(connection(null, null, null)));
        service.disconnect(USER, "p");
        verify(connections).deleteByUserId(USER);
        verify(audit).record(eq("p"), eq("github_connection"), eq(USER), eq("DISCONNECT"), any(), any());
    }

    @Test
    void statusShowsTheLogin() {
        when(connections.findByUserId(USER)).thenReturn(Optional.of(connection(null, null, null)));

        assertThat(service.status(USER)).isEqualTo(new GitHubService.ConnectionStatus(true, true, "student42"));
    }
}
