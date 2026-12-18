package edu.sit.skillproof.repo;

import edu.sit.skillproof.security.CurrentUser;
import edu.sit.skillproof.user.AccountService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** FR-EV-1, FR-EV-2: list GitHub repos and select the ones to analyse, through the App or as public repos. */
@RestController
@RequestMapping("/api/v1/repos")
@PreAuthorize("hasRole('STUDENT')")
public class RepoController {

    private final RepoService repos;
    private final AccountService accounts;

    public RepoController(RepoService repos, AccountService accounts) {
        this.repos = repos;
        this.accounts = accounts;
    }

    /** GitHub names: the owner is letters, digits and hyphens; a repo name may not be "." or "..". */
    public record SelectRequest(
            @NotBlank @Pattern(regexp = "^[A-Za-z0-9][A-Za-z0-9-]{0,38}/(?!\\.{1,2}$)[\\w.-]{1,100}$") String fullName) {
    }

    /** A public repository and the GitHub username whose commits are the student's (D58). */
    public record PublicRequest(
            @NotBlank @Pattern(regexp = "^[A-Za-z0-9][A-Za-z0-9-]{0,38}/(?!\\.{1,2}$)[\\w.-]{1,100}$") String fullName,
            @NotBlank @Pattern(regexp = "^[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?$") String login) {
    }

    @GetMapping
    public List<RepoService.SelectedRepo> selected(@AuthenticationPrincipal Jwt jwt) {
        return repos.selected(CurrentUser.id(jwt));
    }

    @GetMapping("/available")
    public List<RepoService.AvailableRepo> available(@AuthenticationPrincipal Jwt jwt) {
        return repos.available(CurrentUser.id(jwt));
    }

    @PostMapping
    @ResponseStatus(HttpStatus.ACCEPTED)
    public RepoService.SelectResult select(@Valid @RequestBody SelectRequest request, @AuthenticationPrincipal Jwt jwt) {
        long userId = CurrentUser.id(jwt);
        return repos.select(userId, accounts.get(userId).getPseudoId(), request.fullName());
    }

    @PostMapping("/public")
    @ResponseStatus(HttpStatus.ACCEPTED)
    public RepoService.SelectResult selectPublic(@Valid @RequestBody PublicRequest request,
                                                 @AuthenticationPrincipal Jwt jwt) {
        long userId = CurrentUser.id(jwt);
        return repos.selectPublic(userId, accounts.get(userId).getPseudoId(), request.fullName(), request.login());
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void remove(@PathVariable long id, @AuthenticationPrincipal Jwt jwt) {
        long userId = CurrentUser.id(jwt);
        repos.remove(userId, accounts.get(userId).getPseudoId(), id);
    }
}
