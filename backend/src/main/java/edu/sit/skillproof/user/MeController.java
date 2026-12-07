package edu.sit.skillproof.user;

import edu.sit.skillproof.config.AppProperties;
import edu.sit.skillproof.consent.ConsentService;
import edu.sit.skillproof.security.CurrentUser;
import edu.sit.skillproof.user.UserDtos.MeResponse;
import edu.sit.skillproof.user.UserDtos.UserView;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/me")
public class MeController {

    private final AccountService accounts;
    private final ConsentService consents;
    private final AppProperties properties;

    public MeController(AccountService accounts, ConsentService consents, AppProperties properties) {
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
}
