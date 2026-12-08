package edu.sit.skillproof.user;

import edu.sit.skillproof.config.AppProperties;
import edu.sit.skillproof.consent.ConsentService;
import edu.sit.skillproof.security.CurrentUser;
import edu.sit.skillproof.user.UserDtos.MeResponse;
import edu.sit.skillproof.user.UserDtos.UserView;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/me")
public class MeController {

    private final AccountService accounts;
    private final ConsentService consents;
    private final AppProperties properties;
    private final DataDeletionService deletion;

    public record DeleteRequest(@NotNull String confirm) {
    }

    public MeController(AccountService accounts, ConsentService consents, AppProperties properties,
                        DataDeletionService deletion) {
        this.deletion = deletion;
        this.accounts = accounts;
        this.consents = consents;
        this.properties = properties;
    }

    @GetMapping
    public MeResponse me(@AuthenticationPrincipal Jwt jwt) {
        User user = accounts.get(CurrentUser.id(jwt));
        return new MeResponse(UserView.of(user), consents.hasActiveConsent(user.getId()),
                properties.consent().version());
    }

    /** FR-AC-3: delete everything this student has given us. The client signs out afterwards. */
    @DeleteMapping("/data")
    @PreAuthorize("hasRole('STUDENT')")
    public DataDeletionService.DeletionResult deleteData(@Valid @RequestBody DeleteRequest request,
                                                         @AuthenticationPrincipal Jwt jwt) {
        return deletion.deleteAll(CurrentUser.id(jwt), request.confirm());
    }
}
