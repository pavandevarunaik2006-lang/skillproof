package edu.sit.skillproof.github;

import edu.sit.skillproof.security.CurrentUser;
import edu.sit.skillproof.user.AccountService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/**
 * FR-EV-1: GitHub App sign-in. GitHub redirects the browser to the frontend
 * (/app/github/callback), which posts the code and state here with the student's JWT.
 */
@RestController
@RequestMapping("/api/v1/github")
@PreAuthorize("hasRole('STUDENT')")
public class GitHubController {

    private final GitHubService github;
    private final AccountService accounts;

    public GitHubController(GitHubService github, AccountService accounts) {
        this.github = github;
        this.accounts = accounts;
    }

    public record CallbackRequest(@NotBlank String code, @NotBlank String state) {
    }

    @GetMapping("/status")
    public GitHubService.ConnectionStatus status(@AuthenticationPrincipal Jwt jwt) {
        return github.status(CurrentUser.id(jwt));
    }

    @GetMapping("/oauth/start")
    public GitHubService.StartLinks start(@AuthenticationPrincipal Jwt jwt) {
        return github.start(CurrentUser.id(jwt));
    }

    @PostMapping("/oauth/callback")
    public GitHubService.ConnectionStatus callback(@Valid @RequestBody CallbackRequest request,
                                                   @AuthenticationPrincipal Jwt jwt) {
        long userId = CurrentUser.id(jwt);
        return github.completeSignIn(userId, accounts.get(userId).getPseudoId(), request.code(), request.state());
    }

    @DeleteMapping("/connection")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void disconnect(@AuthenticationPrincipal Jwt jwt) {
        long userId = CurrentUser.id(jwt);
        github.disconnect(userId, accounts.get(userId).getPseudoId());
    }
}
