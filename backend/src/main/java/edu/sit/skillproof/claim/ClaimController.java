package edu.sit.skillproof.claim;

import edu.sit.skillproof.review.EvidenceCardService;
import edu.sit.skillproof.security.CurrentUser;
import edu.sit.skillproof.user.AccountService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** FR-CC-1..4: claims, ClaimCheck runs and the evidence list. */
@RestController
@RequestMapping("/api/v1/claims")
public class ClaimController {

    private final EvidenceCardService cards;
    private final ClaimService claims;
    private final AccountService accounts;

    public ClaimController(ClaimService claims, AccountService accounts, EvidenceCardService cards) {
        this.cards = cards;
        this.claims = claims;
        this.accounts = accounts;
    }

    public record NormaliseRequest(@NotBlank @Size(max = 255) String text) {
    }

    public record CreateRequest(@NotBlank String skillCode, @NotNull Claim.Level level,
                                @NotBlank @Size(max = 255) String rawText) {
    }

    @PostMapping("/normalize")
    @PreAuthorize("hasRole('STUDENT')")
    public ClaimService.Normalisation normalise(@Valid @RequestBody NormaliseRequest request,
                                                @AuthenticationPrincipal Jwt jwt) {
        return claims.normalise(CurrentUser.id(jwt), request.text());
    }

    @GetMapping
    @PreAuthorize("hasRole('STUDENT')")
    public List<ClaimService.ClaimView> list(@AuthenticationPrincipal Jwt jwt) {
        return claims.list(CurrentUser.id(jwt));
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasRole('STUDENT')")
    public ClaimService.ClaimView create(@Valid @RequestBody CreateRequest request, @AuthenticationPrincipal Jwt jwt) {
        long userId = CurrentUser.id(jwt);
        return claims.create(userId, accounts.get(userId).getPseudoId(), request.skillCode(), request.level(),
                request.rawText());
    }

    @PostMapping("/{id}/analyze")
    @ResponseStatus(HttpStatus.ACCEPTED)
    @PreAuthorize("hasRole('STUDENT')")
    public ClaimService.AnalyzeResult analyse(@PathVariable long id, @AuthenticationPrincipal Jwt jwt) {
        return claims.analyse(CurrentUser.id(jwt), id);
    }

    @GetMapping("/{id}/evidence")
    @PreAuthorize("hasAnyRole('STUDENT', 'FACULTY', 'ADMIN')")
    public ClaimService.EvidenceList evidence(@PathVariable long id, @AuthenticationPrincipal Jwt jwt) {
        boolean staff = !"STUDENT".equals(jwt.getClaimAsString("role"));
        return claims.evidenceList(CurrentUser.id(jwt), staff, id);
    }

    /** FR-EC-2: the EvidenceCard. Students see their own; faculty and admins any. */
    @GetMapping("/{id}/card")
    @PreAuthorize("hasAnyRole('STUDENT', 'FACULTY', 'ADMIN')")
    public EvidenceCardService.CardView card(@PathVariable long id, @AuthenticationPrincipal Jwt jwt) {
        boolean staff = !"STUDENT".equals(jwt.getClaimAsString("role"));
        return cards.card(CurrentUser.id(jwt), staff, id);
    }
}
