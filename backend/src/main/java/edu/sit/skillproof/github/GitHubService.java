package edu.sit.skillproof.github;

import edu.sit.skillproof.audit.AuditService;
import edu.sit.skillproof.common.ApiExceptionHandler.ApiException;
import edu.sit.skillproof.config.AppProperties;
import edu.sit.skillproof.config.IntakeProperties;
import edu.sit.skillproof.consent.ConsentService;
import edu.sit.skillproof.github.GitHubApi.GitHubRepo;
import edu.sit.skillproof.github.GitHubApi.GitHubUser;
import edu.sit.skillproof.github.GitHubApi.TokenGrant;
import edu.sit.skillproof.intake.TokenCipher;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * GitHub App sign-in and repo listing for students (FR-EV-1, D3, D6, D27).
 *
 * <p>Every method first checks consent (FR-AC-2): no GitHub call is made without it.
 * Tokens are read-only user tokens, encrypted at rest (NFR-3), refreshed when they expire.
 */
@Service
public class GitHubService {

    private static final Duration EXPIRY_SKEW = Duration.ofMinutes(2);

    private final GitHubApi github;
    private final GitHubConnectionRepository connections;
    private final TokenCipher cipher;
    private final ConsentService consents;
    private final AuditService audit;
    private final IntakeProperties.GitHub settings;
    private final TransactionTemplate transactions;
    private final OAuthState states;
    private final Clock clock;

    public GitHubService(GitHubApi github, GitHubConnectionRepository connections, TokenCipher cipher,
                         ConsentService consents, AuditService audit, IntakeProperties intake,
                         AppProperties app, TransactionTemplate transactions, Clock clock) {
        this.github = github;
        this.connections = connections;
        this.cipher = cipher;
        this.consents = consents;
        this.audit = audit;
        this.settings = intake.github();
        this.transactions = transactions;
        this.states = new OAuthState(app.jwt().secret(), clock);
        this.clock = clock;
    }

    public record ConnectionStatus(boolean configured, boolean connected, String login) {
    }

    /** Where to send the student: installing the app (choosing repos) also authorises it. */
    public record StartLinks(String installUrl, String authorizeUrl) {
    }

    public ConnectionStatus status(long userId) {
        Optional<GitHubConnection> connection = connections.findByUserId(userId);
        return new ConnectionStatus(settings.configured(), connection.isPresent(),
                connection.map(GitHubConnection::getGithubLogin).orElse(null));
    }

    public StartLinks start(long userId) {
        consents.requireActiveConsent(userId);
        requireConfigured();
        String state = URLEncoder.encode(states.issue(userId), StandardCharsets.UTF_8);
        return new StartLinks(
                settings.webUrl() + "/apps/" + settings.appSlug() + "/installations/new?state=" + state,
                settings.webUrl() + "/login/oauth/authorize?client_id="
                        + URLEncoder.encode(settings.clientId(), StandardCharsets.UTF_8) + "&state=" + state);
    }

    public ConnectionStatus completeSignIn(long userId, String actorPseudoId, String code, String state) {
        consents.requireActiveConsent(userId);
        requireConfigured();
        if (!states.verify(state, userId)) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "github-state-invalid", "GitHub sign-in expired",
                    "This GitHub sign-in link is invalid or older than ten minutes. Start again.");
        }
        if (code == null || code.isBlank()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "github-code-missing", "GitHub sign-in incomplete",
                    "GitHub did not return a sign-in code. Start again.");
        }
        TokenGrant grant = github.exchangeCode(code);
        GitHubUser user = github.currentUser(grant.accessToken());
        transactions.executeWithoutResult(status -> {
            GitHubConnection connection = connections.findByUserId(userId).orElseGet(() -> new GitHubConnection(userId));
            connection.update(user.id(), user.login());
            store(connection, grant);
            connections.save(connection);
            audit.record(actorPseudoId, "github_connection", userId, "CONNECT", null, Map.of("connected", true));
        });
        return status(userId);
    }

    public void disconnect(long userId, String actorPseudoId) {
        transactions.executeWithoutResult(status -> {
            if (connections.findByUserId(userId).isPresent()) {
                connections.deleteByUserId(userId);
                audit.record(actorPseudoId, "github_connection", userId, "DISCONNECT",
                        Map.of("connected", true), Map.of("connected", false));
            }
        });
    }

    public List<GitHubRepo> accessibleRepos(long userId) {
        consents.requireActiveConsent(userId);
        return github.accessibleRepos(accessToken(userId));
    }

    /** A valid access token for the student, refreshed first if it is about to expire. */
    public String accessToken(long userId) {
        consents.requireActiveConsent(userId);
        GitHubConnection connection = connections.findByUserId(userId).orElseThrow(() ->
                new ApiException(HttpStatus.CONFLICT, "github-not-connected", "GitHub not connected",
                        "Connect GitHub before choosing repositories."));
        Instant now = Instant.now(clock);
        Instant expiresAt = connection.getAccessTokenExpiresAt();
        if (expiresAt == null || expiresAt.isAfter(now.plus(EXPIRY_SKEW))) {
            return cipher.decrypt(connection.getAccessTokenEnc());
        }
        boolean canRefresh = connection.getRefreshTokenEnc() != null
                && (connection.getRefreshTokenExpiresAt() == null || connection.getRefreshTokenExpiresAt().isAfter(now));
        if (!canRefresh) {
            throw new ApiException(HttpStatus.CONFLICT, "github-reconnect", "Reconnect GitHub",
                    "Your GitHub authorisation has expired. Connect GitHub again.");
        }
        TokenGrant grant = github.refresh(cipher.decrypt(connection.getRefreshTokenEnc()));
        transactions.executeWithoutResult(status -> {
            store(connection, grant);
            connections.save(connection);
        });
        return grant.accessToken();
    }

    /**
     * Addresses that identify the student's commits: verified emails plus GitHub's noreply forms.
     * Sent only to the internal AI service for git blame, never to the LLM, never stored (principle 4).
     */
    public List<String> authorEmails(long userId, String accessToken) {
        GitHubConnection connection = connections.findByUserId(userId).orElseThrow();
        LinkedHashSet<String> emails = new LinkedHashSet<>(github.verifiedEmails(accessToken));
        emails.add(connection.getGithubUserId() + "+" + connection.getGithubLogin() + "@users.noreply.github.com");
        emails.add(connection.getGithubLogin() + "@users.noreply.github.com");
        return new ArrayList<>(emails);
    }

    /** A public repository by owner and name; private or missing repositories are refused (D58). */
    public GitHubRepo publicRepo(String owner, String name) {
        GitHubRepo repo = github.publicRepo(owner, name);
        if (repo.isPrivate()) {
            throw new ApiException(HttpStatus.NOT_FOUND, "repo-not-public", "Repository not public",
                    owner + "/" + name + " is private. Connect the GitHub App to read private repositories.");
        }
        return repo;
    }

    /**
     * Addresses for a public repository's commits by {@code login}: its noreply forms and the emails GitHub
     * attributes to that account in the repository. Sent only to the internal AI service, never stored.
     */
    public List<String> publicAuthorEmails(String owner, String name, String login) {
        GitHubUser user = github.publicUser(login);
        LinkedHashSet<String> emails = new LinkedHashSet<>();
        emails.add(user.id() + "+" + user.login() + "@users.noreply.github.com");
        emails.add(user.login() + "@users.noreply.github.com");
        emails.addAll(github.publicCommitEmails(owner, name, user.login()));
        return new ArrayList<>(emails);
    }

    private void store(GitHubConnection connection, TokenGrant grant) {
        Instant now = Instant.now(clock);
        connection.storeTokens(
                cipher.encrypt(grant.accessToken()),
                grant.expiresInSeconds() == null ? null : now.plusSeconds(grant.expiresInSeconds()),
                grant.refreshToken() == null ? null : cipher.encrypt(grant.refreshToken()),
                grant.refreshExpiresInSeconds() == null ? null : now.plusSeconds(grant.refreshExpiresInSeconds()));
    }

    private void requireConfigured() {
        if (!settings.configured()) {
            throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "github-not-configured", "GitHub not set up",
                    "This SkillProof server has no GitHub App configured yet. Ask the administrator.");
        }
    }
}
