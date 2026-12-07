package edu.sit.skillproof.user;

import edu.sit.skillproof.security.TokenService;
import edu.sit.skillproof.user.UserDtos.LoginRequest;
import edu.sit.skillproof.user.UserDtos.RegisterRequest;
import edu.sit.skillproof.user.UserDtos.TokenResponse;
import edu.sit.skillproof.user.UserDtos.UserView;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/auth")
public class AuthController {

    private final AccountService accounts;
    private final TokenService tokens;

    public AuthController(AccountService accounts, TokenService tokens) {
        this.accounts = accounts;
        this.tokens = tokens;
    }

    @PostMapping("/register")
    @ResponseStatus(HttpStatus.CREATED)
    public TokenResponse register(@Valid @RequestBody RegisterRequest request) {
        return tokenFor(accounts.registerStudent(request));
    }

    @PostMapping("/login")
    public TokenResponse login(@Valid @RequestBody LoginRequest request) {
        return tokenFor(accounts.authenticate(request.email(), request.password()));
    }

    private TokenResponse tokenFor(User user) {
        return new TokenResponse(tokens.issue(user), "Bearer", tokens.ttl().toSeconds(), UserView.of(user));
    }
}
