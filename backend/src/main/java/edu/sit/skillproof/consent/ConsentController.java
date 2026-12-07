package edu.sit.skillproof.consent;

import edu.sit.skillproof.security.CurrentUser;
import edu.sit.skillproof.user.AccountService;
import edu.sit.skillproof.user.User;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import java.time.Instant;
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

/** FR-AC-2: students record consent before any GitHub access or evidence intake. */
@RestController
@RequestMapping("/api/v1/consents")
@PreAuthorize("hasRole('STUDENT')")
public class ConsentController {

    private final ConsentService consents;
    private final AccountService accounts;

    public ConsentController(ConsentService consents, AccountService accounts) {
        this.consents = consents;
        this.accounts = accounts;
    }

    public record ConsentStatus(String version, String scope, boolean granted) {
    }

    public record GrantRequest(@NotBlank String version) {
    }

    public record GrantResponse(String version, String scope, Instant grantedAt) {
    }

    @GetMapping("/current")
    public ConsentStatus current(@AuthenticationPrincipal Jwt jwt) {
        return new ConsentStatus(consents.currentVersion(), consents.currentScope(),
                consents.hasActiveConsent(CurrentUser.id(jwt)));
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public GrantResponse grant(@Valid @RequestBody GrantRequest request, @AuthenticationPrincipal Jwt jwt) {
        User user = accounts.get(CurrentUser.id(jwt));
        Consent consent = consents.grant(user.getId(), user.getPseudoId(), request.version());
        return new GrantResponse(consent.getVersion(), consent.getScope(), consent.getGrantedAt());
    }

    @DeleteMapping
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void revoke(@AuthenticationPrincipal Jwt jwt) {
        User user = accounts.get(CurrentUser.id(jwt));
        consents.revoke(user.getId(), user.getPseudoId());
    }
}
